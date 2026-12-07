const request = require('supertest');
const app = require('../app');
const User = require('../models/User');
const { setupTestDB, clearTestDB, teardownTestDB } = require('./setup');

describe('Authentication & Role Assignment Security', () => {
  beforeAll(async () => {
    await setupTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  test('POST /api/auth/register - registers an AUTHOR and hashes password', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Alice Author',
      email: 'alice@example.com',
      password: 'password123',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.email).toBe('alice@example.com');
    expect(res.body.user.role).toBe('AUTHOR');
    expect(res.body.user.password).toBeUndefined();

    const dbUser = await User.findOne({ email: 'alice@example.com' }).select('+password');
    expect(dbUser).not.toBeNull();
    expect(dbUser.password).not.toBe('password123');
  });

  test('POST /api/auth/register - registers an EDITOR only with valid invite code', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Edward Editor',
      email: 'editor@example.com',
      password: 'password123',
      role: 'EDITOR',
      editorInviteCode: process.env.EDITOR_INVITE_CODE,
    });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('EDITOR');
  });

  test('POST /api/auth/register - rejects EDITOR registration without valid invite code', async () => {
    const resMissing = await request(app).post('/api/auth/register').send({
      name: 'Fake Editor',
      email: 'fake@example.com',
      password: 'password123',
      role: 'EDITOR',
    });
    expect(resMissing.status).toBe(403);

    const resWrong = await request(app).post('/api/auth/register').send({
      name: 'Fake Editor',
      email: 'fake2@example.com',
      password: 'password123',
      role: 'EDITOR',
      editorInviteCode: 'WRONG-CODE',
    });
    expect(resWrong.status).toBe(403);
  });

  test('POST /api/auth/register - rejects arbitrary role manipulation', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Hacker',
      email: 'hacker@example.com',
      password: 'password123',
      role: 'ADMIN',
    });

    expect(res.status).toBe(403);
  });

  test('POST /api/auth/register - rejects duplicate email', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'dup@example.com',
      password: 'password123',
    });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Alice 2',
      email: 'dup@example.com',
      password: 'password456',
    });

    expect(res.status).toBe(409);
  });

  test('POST /api/auth/login - succeeds with valid credentials and rejects wrong password', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Bob Author',
      email: 'bob@example.com',
      password: 'secret123',
    });

    const badRes = await request(app).post('/api/auth/login').send({
      email: 'bob@example.com',
      password: 'wrongpassword',
    });
    expect(badRes.status).toBe(401);

    const goodRes = await request(app).post('/api/auth/login').send({
      email: 'bob@example.com',
      password: 'secret123',
    });
    expect(goodRes.status).toBe(200);
    expect(goodRes.body.token).toBeTruthy();
    expect(goodRes.body.user.role).toBe('AUTHOR');
  });

  test('GET /api/auth/me - rejects missing/invalid JWT and succeeds with valid JWT', async () => {
    const missingRes = await request(app).get('/api/auth/me');
    expect(missingRes.status).toBe(401);

    const invalidRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(invalidRes.status).toBe(401);

    const regRes = await request(app).post('/api/auth/register').send({
      name: 'Carol',
      email: 'carol@example.com',
      password: 'password123',
    });

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${regRes.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('carol@example.com');
  });

  test('POST /api/auth/logout - revokes JWT token in revoked_tokens and blocks reuse', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'Logout Tester',
      email: 'logout@example.com',
      password: 'password123',
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'logout@example.com',
      password: 'password123',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.lastLoginAt).toBeTruthy();

    const token = loginRes.body.token;
    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    const reuseRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(reuseRes.status).toBe(401);
  });
});
