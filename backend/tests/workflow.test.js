const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const Content = require('../models/Content');
const AuditLog = require('../models/AuditLog');
const { connectDB, disconnectDB } = require('../config/db');
const { setupTestDB, clearTestDB, teardownTestDB } = require('./setup');

async function createUserAndToken({ name, email, role = 'AUTHOR' }) {
  const payload = {
    name,
    email,
    password: 'password123',
    role,
    ...(role === 'EDITOR' ? { editorInviteCode: process.env.EDITOR_INVITE_CODE } : {}),
  };
  const res = await request(app).post('/api/auth/register').send(payload);
  return {
    token: res.body.token,
    user: res.body.user,
  };
}

describe('Content Workflow, Authorization & Critical Immutability', () => {
  let authorOne;
  let authorTwo;
  let editor;

  beforeAll(async () => {
    await setupTestDB();
  });

  beforeEach(async () => {
    authorOne = await createUserAndToken({
      name: 'Author One',
      email: 'author1@example.com',
      role: 'AUTHOR',
    });
    authorTwo = await createUserAndToken({
      name: 'Author Two',
      email: 'author2@example.com',
      role: 'AUTHOR',
    });
    editor = await createUserAndToken({
      name: 'Chief Editor',
      email: 'editor@example.com',
      role: 'EDITOR',
    });
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await teardownTestDB();
  });

  describe('Role-Based Authorization & Ownership', () => {
    test('Author cannot access editor APIs and Editor cannot access author-only APIs', async () => {
      const createRes = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({
          title: 'First Draft Title',
          body: 'This is a valid draft body with sufficient length.',
        });
      expect(createRes.status).toBe(201);
      const contentId = createRes.body.content._id;

      // Author blocked from editor endpoints
      const edSubRes = await request(app)
        .get('/api/editor/submissions')
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(edSubRes.status).toBe(403);

      const edListRes = await request(app)
        .get('/api/editor/content')
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(edListRes.status).toBe(403);

      const edPubRes = await request(app)
        .patch(`/api/editor/content/${contentId}/publish`)
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(edPubRes.status).toBe(403);

      const edRejRes = await request(app)
        .patch(`/api/editor/content/${contentId}/reject`)
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({ rejectionReason: 'Not allowed' });
      expect(edRejRes.status).toBe(403);

      // Editor blocked from author-only endpoints
      const edCreateRes = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${editor.token}`)
        .send({ title: 'Editor Post', body: 'Editors should not create author drafts.' });
      expect(edCreateRes.status).toBe(403);

      const edMyRes = await request(app)
        .get('/api/content/my')
        .set('Authorization', `Bearer ${editor.token}`);
      expect(edMyRes.status).toBe(403);

      const edEditRes = await request(app)
        .put(`/api/content/${contentId}`)
        .set('Authorization', `Bearer ${editor.token}`)
        .send({ title: 'Hijack', body: 'Editors cannot edit author drafts.' });
      expect(edEditRes.status).toBe(403);

      const edDelRes = await request(app)
        .delete(`/api/content/${contentId}`)
        .set('Authorization', `Bearer ${editor.token}`);
      expect(edDelRes.status).toBe(403);

      // Editor cannot peek at unpublished DRAFT via GET /api/content/:id
      const edDraftView = await request(app)
        .get(`/api/content/${contentId}`)
        .set('Authorization', `Bearer ${editor.token}`);
      expect(edDraftView.status).toBe(403);

      // Editor cannot filter /api/editor/content for DRAFT
      const edDraftFilter = await request(app)
        .get('/api/editor/content?status=DRAFT')
        .set('Authorization', `Bearer ${editor.token}`);
      expect(edDraftFilter.status).toBe(403);

      // Health check & invalid ObjectId handling
      const healthRes = await request(app).get('/api/health');
      expect(healthRes.status).toBe(200);
      expect(healthRes.body.status).toBe('ok');
      expect(healthRes.body.database).toBe('connected');

      const badIdRes = await request(app)
        .get('/api/content/not-a-valid-object-id')
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(badIdRes.status).toBe(400);
    });

    test('Author cannot view, edit, submit, or delete another author content', async () => {
      const createRes = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({
          title: 'Private Author One Draft',
          body: 'Only Author One owns this content item.',
        });
      const contentId = createRes.body.content._id;

      const viewOther = await request(app)
        .get(`/api/content/${contentId}`)
        .set('Authorization', `Bearer ${authorTwo.token}`);
      expect(viewOther.status).toBe(403);

      const editOther = await request(app)
        .put(`/api/content/${contentId}`)
        .set('Authorization', `Bearer ${authorTwo.token}`)
        .send({ title: 'Tampered', body: 'Trying to overwrite another author content.' });
      expect(editOther.status).toBe(403);

      const submitOther = await request(app)
        .patch(`/api/content/${contentId}/submit`)
        .set('Authorization', `Bearer ${authorTwo.token}`);
      expect(submitOther.status).toBe(403);

      const deleteOther = await request(app)
        .delete(`/api/content/${contentId}`)
        .set('Authorization', `Bearer ${authorTwo.token}`);
      expect(deleteOther.status).toBe(403);
    });
  });

  describe('End-to-End Publishing Workflow', () => {
    test('Draft -> Submit -> Reject -> Edit -> Resubmit -> Publish', async () => {
      // 1. Create draft
      const draftRes = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({
          title: 'Initial Article Title',
          body: 'Initial draft body explaining workflow architecture.',
        });
      expect(draftRes.status).toBe(201);
      expect(draftRes.body.content.status).toBe('DRAFT');
      const contentId = draftRes.body.content._id;

      // Editor cannot publish a DRAFT
      const prematurePublish = await request(app)
        .patch(`/api/editor/content/${contentId}/publish`)
        .set('Authorization', `Bearer ${editor.token}`);
      expect(prematurePublish.status).toBe(400);

      // 2. Author submits draft
      const submitRes = await request(app)
        .patch(`/api/content/${contentId}/submit`)
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(submitRes.status).toBe(200);
      expect(submitRes.body.content.status).toBe('SUBMITTED');
      expect(submitRes.body.content.submittedAt).toBeTruthy();

      // 3. Editor sees it in submissions
      const queueRes = await request(app)
        .get('/api/editor/submissions')
        .set('Authorization', `Bearer ${editor.token}`);
      expect(queueRes.status).toBe(200);
      expect(queueRes.body.items).toHaveLength(1);
      expect(queueRes.body.items[0]._id).toBe(contentId);

      // Rejection requires reason
      const badReject = await request(app)
        .patch(`/api/editor/content/${contentId}/reject`)
        .set('Authorization', `Bearer ${editor.token}`)
        .send({ rejectionReason: '' });
      expect(badReject.status).toBe(400);

      // 4. Editor rejects with reason
      const rejectRes = await request(app)
        .patch(`/api/editor/content/${contentId}/reject`)
        .set('Authorization', `Bearer ${editor.token}`)
        .send({ rejectionReason: 'Please add concrete implementation details.' });
      expect(rejectRes.status).toBe(200);
      expect(rejectRes.body.content.status).toBe('REJECTED');
      expect(rejectRes.body.content.rejectionReason).toBe(
        'Please add concrete implementation details.'
      );

      // 5. Author edits rejected content
      const editRejectedRes = await request(app)
        .put(`/api/content/${contentId}`)
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({
          title: 'Revised Article Title',
          body: 'Updated article body with detailed implementation examples and verification.',
        });
      expect(editRejectedRes.status).toBe(200);
      expect(editRejectedRes.body.content.title).toBe('Revised Article Title');

      // 6. Author resubmits
      const resubmitRes = await request(app)
        .patch(`/api/content/${contentId}/submit`)
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(resubmitRes.status).toBe(200);
      expect(resubmitRes.body.content.status).toBe('SUBMITTED');
      expect(resubmitRes.body.content.rejectionReason).toBe('');

      // 7. Editor publishes
      const publishRes = await request(app)
        .patch(`/api/editor/content/${contentId}/publish`)
        .set('Authorization', `Bearer ${editor.token}`);
      expect(publishRes.status).toBe(200);
      expect(publishRes.body.content.status).toBe('PUBLISHED');
      expect(publishRes.body.content.publishedAt).toBeTruthy();
      expect(publishRes.body.content.publishedBy._id).toBe(editor.user.id);
      expect(publishRes.body.content.contentNo).toMatch(/^PUB-\d{4}-\d{6}$/);
      expect(publishRes.body.content.authorRef.name).toBe('Author One');
      expect(publishRes.body.content.decision.outcome).toBe('PUBLISHED');
      expect(publishRes.body.content.history.map((h) => h.action)).toEqual([
        'CREATED',
        'SUBMITTED',
        'REJECTED',
        'EDITED',
        'RESUBMITTED',
        'PUBLISHED',
      ]);
    });

    test('Validation, draft deletion, submitted lock, and dynamic status filtering', async () => {
      // Short title / body validation
      const badCreate = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({ title: 'Hi', body: 'Too short' });
      expect(badCreate.status).toBe(400);

      // Create and delete a DRAFT
      const draftToDelete = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({ title: 'Disposable Draft', body: 'Draft content that will be deleted.' });
      expect(draftToDelete.status).toBe(201);

      const delDraftRes = await request(app)
        .delete(`/api/content/${draftToDelete.body.content._id}`)
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(delDraftRes.status).toBe(200);

      const afterDelGet = await request(app)
        .get(`/api/content/${draftToDelete.body.content._id}`)
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(afterDelGet.status).toBe(404);

      // Create, submit, and verify SUBMITTED cannot be edited or deleted while under review
      const subItem = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({ title: 'Under Review Item', body: 'Content locked while under editorial review.' });
      const subId = subItem.body.content._id;

      await request(app)
        .patch(`/api/content/${subId}/submit`)
        .set('Authorization', `Bearer ${authorOne.token}`);

      const editWhileSubmitted = await request(app)
        .put(`/api/content/${subId}`)
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({ title: 'Sneaky Edit', body: 'Should be blocked while submitted.' });
      expect(editWhileSubmitted.status).toBe(400);

      const deleteWhileSubmitted = await request(app)
        .delete(`/api/content/${subId}`)
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(deleteWhileSubmitted.status).toBe(400);

      // Dynamic filtering on GET /api/content/my?status=SUBMITTED
      const filteredRes = await request(app)
        .get('/api/content/my?status=SUBMITTED')
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(filteredRes.status).toBe(200);
      expect(filteredRes.body.items).toHaveLength(1);
      expect(filteredRes.body.counts.SUBMITTED).toBe(1);
    });
  });

  describe('6-Collection Audit Logs, Counters & Workflow Config', () => {
    test('Audit logs are append-only, record immutability blocks, and editor can manage workflow config', async () => {
      // Author cannot access editor audit logs or workflow config
      const authorLogsRes = await request(app)
        .get('/api/editor/audit-logs')
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(authorLogsRes.status).toBe(403);

      const authorCfgRes = await request(app)
        .put('/api/editor/config')
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({ maxDraftsPerAuthor: 5 });
      expect(authorCfgRes.status).toBe(403);

      // Editor updates workflow config
      const updateCfgRes = await request(app)
        .put('/api/editor/config')
        .set('Authorization', `Bearer ${editor.token}`)
        .send({ maxDraftsPerAuthor: 2, minRejectionReasonLength: 5 });
      expect(updateCfgRes.status).toBe(200);
      expect(updateCfgRes.body.config.maxDraftsPerAuthor).toBe(2);

      // Create two sequential drafts (testing Counter sequence + maxDraftsPerAuthor limit)
      const d1 = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({ title: 'First Sequence', body: 'Draft one content body text.' });
      const d2 = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({ title: 'Second Sequence', body: 'Draft two content body text.' });
      expect(d1.status).toBe(201);
      expect(d2.status).toBe(201);
      expect(d1.body.content.contentNo).not.toBe(d2.body.content.contentNo);

      const d3 = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({ title: 'Third Sequence', body: 'Should be blocked by maxDraftsPerAuthor.' });
      expect(d3.status).toBe(400);

      // Audit logs endpoint returns records and AuditLog model blocks mutation/deletion
      const logsRes = await request(app)
        .get('/api/editor/audit-logs')
        .set('Authorization', `Bearer ${editor.token}`);
      expect(logsRes.status).toBe(200);
      expect(logsRes.body.items.length).toBeGreaterThan(0);

      await expect(
        AuditLog.findOneAndUpdate({}, { action: 'TAMPERED' })
      ).rejects.toMatchObject({ statusCode: 403 });
      await expect(AuditLog.deleteMany({})).rejects.toMatchObject({ statusCode: 403 });
    });
  });

  describe('CRITICAL IMMUTABILITY RULE', () => {
    test('Published content rejects all edit, delete, resubmit, republish, and reject API & DB operations with 403', async () => {
      const draftRes = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({
          title: 'Immutable Release Notes',
          body: 'Once published, this article must remain permanently locked.',
        });
      const contentId = draftRes.body.content._id;

      await request(app)
        .patch(`/api/content/${contentId}/submit`)
        .set('Authorization', `Bearer ${authorOne.token}`);

      const pubRes = await request(app)
        .patch(`/api/editor/content/${contentId}/publish`)
        .set('Authorization', `Bearer ${editor.token}`);
      expect(pubRes.status).toBe(200);

      // 1. Author cannot edit title/body
      const authorEdit = await request(app)
        .put(`/api/content/${contentId}`)
        .set('Authorization', `Bearer ${authorOne.token}`)
        .send({ title: 'Mutated Title', body: 'Mutated body text trying to bypass lock.' });
      expect(authorEdit.status).toBe(403);
      expect(authorEdit.body.message).toMatch(/immutable/i);

      // 2. Author cannot delete published content
      const authorDelete = await request(app)
        .delete(`/api/content/${contentId}`)
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(authorDelete.status).toBe(403);

      // 3. Author cannot resubmit published content
      const authorSubmit = await request(app)
        .patch(`/api/content/${contentId}/submit`)
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(authorSubmit.status).toBe(403);

      // 4. Editor cannot republish or modify published content
      const editorRepublish = await request(app)
        .patch(`/api/editor/content/${contentId}/publish`)
        .set('Authorization', `Bearer ${editor.token}`)
        .send({ title: 'Editor Overwrite', body: 'Attempting editor payload mutation.' });
      expect(editorRepublish.status).toBe(403);

      // 5. Editor cannot reject published content
      const editorReject = await request(app)
        .patch(`/api/editor/content/${contentId}/reject`)
        .set('Authorization', `Bearer ${editor.token}`)
        .send({ rejectionReason: 'Trying to unpublish' });
      expect(editorReject.status).toBe(403);

      // 6. Database/Mongoose layer itself blocks direct update & delete on published doc
      const dbDoc = await Content.findById(contentId);
      dbDoc.title = 'Direct Mongoose Save Bypass';
      await expect(dbDoc.save()).rejects.toMatchObject({ statusCode: 403 });

      await expect(
        Content.findOneAndUpdate({ _id: contentId }, { title: 'Query Bypass' })
      ).rejects.toMatchObject({ statusCode: 403 });

      await expect(Content.findOneAndDelete({ _id: contentId })).rejects.toMatchObject({
        statusCode: 403,
      });

      // Verify persisted content remained completely untouched
      const verifyRes = await request(app)
        .get(`/api/content/${contentId}`)
        .set('Authorization', `Bearer ${authorOne.token}`);
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.content.title).toBe('Immutable Release Notes');
      expect(verifyRes.body.content.status).toBe('PUBLISHED');
    });
  });
});

describe('Database Persistence Across Restart', () => {
  test('Data persists after disconnecting and restarting MongoDB & Express app', async () => {
    const dbPath = fs.mkdtempSync(path.join(os.tmpdir(), 'fsd28-persist-'));
    let mongod = null;

    try {
      await disconnectDB();

      mongod = await MongoMemoryServer.create({
        instance: {
          dbPath,
          storageEngine: 'wiredTiger',
        },
      });
      const uri = mongod.getUri();
      const dbUriWithName = uri.endsWith('/')
        ? `${uri}fsd28_persist_test`
        : `${uri}/fsd28_persist_test`;
      await connectDB(dbUriWithName);

      // Create author, editor, create + submit + publish content
      const authorReg = await request(app).post('/api/auth/register').send({
        name: 'Persist Author',
        email: 'persist.author@example.com',
        password: 'password123',
      });
      expect(authorReg.status).toBe(201);

      const editorReg = await request(app).post('/api/auth/register').send({
        name: 'Persist Editor',
        email: 'persist.editor@example.com',
        password: 'password123',
        role: 'EDITOR',
        editorInviteCode: process.env.EDITOR_INVITE_CODE,
      });
      expect(editorReg.status).toBe(201);

      const created = await request(app)
        .post('/api/content')
        .set('Authorization', `Bearer ${authorReg.body.token}`)
        .send({
          title: 'Persistent Architecture Article',
          body: 'Verifying real disk-backed MongoDB persistence across restarts.',
        });
      expect(created.status).toBe(201);
      const contentId = created.body.content._id;

      const submitRes = await request(app)
        .patch(`/api/content/${contentId}/submit`)
        .set('Authorization', `Bearer ${authorReg.body.token}`);
      expect(submitRes.status).toBe(200);

      const pubRes = await request(app)
        .patch(`/api/editor/content/${contentId}/publish`)
        .set('Authorization', `Bearer ${editorReg.body.token}`);
      expect(pubRes.status).toBe(200);
      expect(pubRes.body.content.status).toBe('PUBLISHED');

      // Flush WiredTiger pages to disk cleanly and simulate full server & DB shutdown
      await mongoose.connection.db.admin().command({ fsync: 1 });
      await disconnectDB();
      await mongod.stop({ doCleanup: false });

      // Restart DB on same disk path and reconnect
      mongod = await MongoMemoryServer.create({
        instance: {
          dbPath,
          storageEngine: 'wiredTiger',
        },
      });
      const restartedUri = mongod.getUri();
      const restartedDbUri = restartedUri.endsWith('/')
        ? `${restartedUri}fsd28_persist_test`
        : `${restartedUri}/fsd28_persist_test`;
      await connectDB(restartedDbUri);

      // Login again and verify content and immutability survived restart
      const loginRes = await request(app).post('/api/auth/login').send({
        email: 'persist.author@example.com',
        password: 'password123',
      });
      expect(loginRes.status).toBe(200);

      const myRes = await request(app)
        .get('/api/content/my')
        .set('Authorization', `Bearer ${loginRes.body.token}`);
      expect(myRes.status).toBe(200);
      expect(myRes.body.items).toHaveLength(1);
      expect(myRes.body.items[0].title).toBe('Persistent Architecture Article');
      expect(myRes.body.items[0].status).toBe('PUBLISHED');

      // Published content remains immutable after restart
      const editAfterRestart = await request(app)
        .put(`/api/content/${contentId}`)
        .set('Authorization', `Bearer ${loginRes.body.token}`)
        .send({
          title: 'Attempt Edit After Restart',
          body: 'Trying to modify published article after server restart.',
        });
      expect(editAfterRestart.status).toBe(403);
    } finally {
      await disconnectDB();
      if (mongod) {
        await mongod.stop();
      }
      fs.rmSync(dbPath, { recursive: true, force: true });
    }
  });
});
