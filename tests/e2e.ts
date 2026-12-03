import assert from 'node:assert/strict';

const BASE = 'http://localhost:3000';

async function req(path: string, opts: RequestInit = {}, token?: string) {
  const headers = new Headers(opts.headers || {});
  if (!headers.has('Content-Type') && opts.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${BASE}${path}`, { ...opts, headers });
  const text = await res.text();
  let json: unknown = text;
  try {
    json = JSON.parse(text);
  } catch {
    // plain text (e.g. CSV)
  }
  return { status: res.status, data: json as Record<string, any> };
}

async function main() {
  console.log('1. Checking public endpoints & real initial stats...');
  const statsRes = await req('/api/public/stats');
  assert.equal(statsRes.status, 200);
  assert.equal(statsRes.data.stats.totalUsers, 0);
  assert.equal(statsRes.data.settings.commission_rate, 10);
  assert.equal(statsRes.data.settings.real_payment_gateway_enabled, 0);

  const catsRes = await req('/api/public/categories');
  assert.equal(catsRes.status, 200);
  assert.equal(catsRes.data.categories.length, 11);

  console.log('2. Verifying privilege escalation blocks on public registration...');
  const badOwnerReg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'bad@test.com', password: 'Password123', fullName: 'Bad', role: 'owner' }),
  });
  assert.equal(badOwnerReg.status, 403);

  const badAdminReg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'bad2@test.com', password: 'Password123', fullName: 'Bad2', role: 'admin' }),
  });
  assert.equal(badAdminReg.status, 403);

  console.log('3. Claiming first-run Owner account & verifying lock...');
  const ownerClaim = await req('/api/auth/owner-claim', {
    method: 'POST',
    body: JSON.stringify({ email: 'owner@taskearn.test', password: 'OwnerPassword123!', fullName: 'Platform Owner' }),
  });
  assert.equal(ownerClaim.status, 201);
  const ownerToken = ownerClaim.data.token as string;
  assert.equal(ownerClaim.data.user.role, 'owner');

  const secondClaim = await req('/api/auth/owner-claim', {
    method: 'POST',
    body: JSON.stringify({ email: 'owner2@taskearn.test', password: 'OwnerPassword123!', fullName: 'Rogue' }),
  });
  assert.equal(secondClaim.status, 409);

  console.log('4. Registering Client, Referrer Worker, and Referred Worker...');
  const clientReg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'client@taskearn.test', password: 'ClientPassword123', fullName: 'Client Corp', role: 'client' }),
  });
  assert.equal(clientReg.status, 201);
  const clientToken = clientReg.data.token as string;

  const referrerReg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email: 'ref@taskearn.test', password: 'WorkerPassword123', fullName: 'Referrer Worker', role: 'worker' }),
  });
  assert.equal(referrerReg.status, 201);
  const refCode = referrerReg.data.user.referral_code as string;

  const workerReg = await req('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'worker@taskearn.test',
      password: 'WorkerPassword123',
      fullName: 'Skilled Worker',
      role: 'worker',
      referralCode: refCode,
    }),
  });
  assert.equal(workerReg.status, 201);
  const workerToken = workerReg.data.token as string;
  const workerId = workerReg.data.user.id as string;

  console.log('5. Verifying Client Demo Wallet top-up & Real Payment Gateway disabled guard...');
  const realPayRes = await req(
    '/api/payments/initiate',
    { method: 'POST', body: JSON.stringify({ amount: 1000 }) },
    clientToken
  );
  assert.equal(realPayRes.status, 503);

  const topupRes = await req(
    '/api/wallet/demo-topup',
    { method: 'POST', body: JSON.stringify({ amount: 5000 }) },
    clientToken
  );
  assert.equal(topupRes.status, 200);
  assert.equal(topupRes.data.wallet.available_balance, 5000);

  console.log('6. Publishing a ₹1,000 × 2-slot Task and checking atomic budget reservation...');
  const taskCreate = await req(
    '/api/tasks',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'Audit Landing Page Accessibility',
        description: 'Check WCAG AA contrast across landing routes.',
        category: 'Website Testing',
        instructions: '1. Inspect desktop & mobile.\n2. Record findings.',
        requiredProof: 'Written summary + screenshot',
        paymentPerWorker: 1000,
        totalSlots: 2,
        deadline: '2026-12-30',
        publishNow: true,
      }),
    },
    clientToken
  );
  assert.equal(taskCreate.status, 201);
  const taskId = taskCreate.data.task.id as string;

  const clientWalletAfterPublish = await req('/api/wallet', {}, clientToken);
  assert.equal(clientWalletAfterPublish.data.wallet.available_balance, 3000);
  assert.equal(clientWalletAfterPublish.data.wallet.reserved_budget, 2000);

  console.log('7. Worker applying, duplicate application guard, Client accept, File Upload & Proof Submit...');
  const applyRes = await req(`/api/tasks/${taskId}/apply`, { method: 'POST', body: JSON.stringify({ coverNote: 'Ready!' }) }, workerToken);
  assert.equal(applyRes.status, 201);
  const appId = applyRes.data.application.id as string;

  const dupApply = await req(`/api/tasks/${taskId}/apply`, { method: 'POST', body: JSON.stringify({}) }, workerToken);
  assert.equal(dupApply.status, 409);

  const acceptRes = await req(`/api/applications/${appId}`, { method: 'PATCH', body: JSON.stringify({ status: 'Accepted' }) }, clientToken);
  assert.equal(acceptRes.status, 200);

  const uploadRes = await req(
    '/api/uploads',
    {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'proof.txt',
        mimeType: 'text/plain',
        dataBase64: Buffer.from('Verified audit output').toString('base64'),
      }),
    },
    workerToken
  );
  assert.equal(uploadRes.status, 201);
  const attachmentUrl = uploadRes.data.url as string;

  const submitRes = await req(
    `/api/tasks/${taskId}/submit`,
    {
      method: 'POST',
      body: JSON.stringify({ proofText: 'Completed WCAG AA checklist.', attachments: [attachmentUrl] }),
    },
    workerToken
  );
  assert.equal(submitRes.status, 201);
  const subId = submitRes.data.submission.id as string;

  const dupSubmit = await req(
    `/api/tasks/${taskId}/submit`,
    { method: 'POST', body: JSON.stringify({ proofText: 'Duplicate attempt' }) },
    workerToken
  );
  assert.equal(dupSubmit.status, 409);

  console.log('8. Client approving proof -> verifying 10% commission split (₹100 fee / ₹900 worker) & referral bonus...');
  const approveRes = await req(
    `/api/submissions/${subId}/review`,
    { method: 'PATCH', body: JSON.stringify({ status: 'Approved', reviewerNote: 'Clean report' }) },
    clientToken
  );
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.workerEarning, 900);
  assert.equal(approveRes.data.commission, 100);

  const workerWallet = await req('/api/wallet', {}, workerToken);
  assert.equal(workerWallet.data.wallet.available_balance, 900);

  const referrerWallet = await req('/api/wallet', {}, referrerReg.data.token);
  assert.equal(referrerWallet.data.wallet.available_balance, 50);

  console.log('9. Verifying Worker Withdrawal threshold, hold, and Owner settlement...');
  const lowWithdraw = await req(
    '/api/withdrawals',
    { method: 'POST', body: JSON.stringify({ amount: 200, payoutMethod: 'UPI', upiId: 'worker@upi', accountHolder: 'Skilled Worker' }) },
    workerToken
  );
  assert.equal(lowWithdraw.status, 400);

  const wdReq = await req(
    '/api/withdrawals',
    { method: 'POST', body: JSON.stringify({ amount: 600, payoutMethod: 'UPI', upiId: 'worker@upi', accountHolder: 'Skilled Worker' }) },
    workerToken
  );
  assert.equal(wdReq.status, 201);
  const wdId = wdReq.data.withdrawal.id as string;

  const wdPaid = await req(
    `/api/withdrawals/${wdId}`,
    { method: 'PATCH', body: JSON.stringify({ status: 'Paid', paymentReference: 'UTR99887766' }) },
    ownerToken
  );
  assert.equal(wdPaid.status, 200);

  const workerWalletAfterWd = await req('/api/wallet', {}, workerToken);
  assert.equal(workerWalletAfterWd.data.wallet.available_balance, 300);
  assert.equal(workerWalletAfterWd.data.wallet.pending_balance, 0);
  assert.equal(workerWalletAfterWd.data.wallet.withdrawn_amount, 600);

  console.log('10. Verifying Owner RBAC protection, CSV export, Support Ticket, and Reviews...');
  const workerBlockedFromOwner = await req('/api/owner/overview', {}, workerToken);
  assert.equal(workerBlockedFromOwner.status, 403);

  const ownerOverview = await req('/api/owner/overview', {}, ownerToken);
  assert.equal(ownerOverview.status, 200);
  assert.equal(ownerOverview.data.stats.platformCommission, 100);

  const csvRes = await req('/api/owner/reports?format=csv', {}, ownerToken);
  assert.equal(csvRes.status, 200);

  const reviewRes = await req(
    '/api/reviews',
    { method: 'POST', body: JSON.stringify({ taskId, revieweeId: workerId, rating: 5, comment: 'Thorough QA audit.' }) },
    clientToken
  );
  assert.equal(reviewRes.status, 201);

  const ticketRes = await req(
    '/api/support/tickets',
    { method: 'POST', body: JSON.stringify({ subject: 'Need invoice copy', category: 'General', description: 'Please confirm UTR.' }) },
    workerToken
  );
  assert.equal(ticketRes.status, 201);

  console.log('ALL E2E ASSERTIONS PASSED!');
}

main().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});
