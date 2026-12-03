import { existsSync } from 'fs';
import { mkdir, readFile, rm, writeFile } from 'fs/promises';
import { BadRequestError } from 'helpful-errors';
import { basename, resolve } from 'path';
import { getUuid } from 'uuid-fns';

import { DeclastructPlan } from '@/src/domain.objects/DeclastructPlan';

import { executeApplyCommand } from './apply';
import { executePlanCommand } from './plan';

/**
 * .what = clones a fixture file into temp dir with unique exid
 * .why = enables parallel test execution without race conditions
 */
const cloneFixtureWithExid = async (input: {
  fixturePath: string;
  tempDir: string;
  exid: string;
}): Promise<string> => {
  const content = await readFile(input.fixturePath, 'utf-8');
  const replaced = content.replace(/__TEST_EXID__/g, input.exid);
  const targetPath = resolve(input.tempDir, basename(input.fixturePath));
  await writeFile(targetPath, replaced, 'utf-8');
  return targetPath;
};

/**
 * .what = generates unique temp directory for test run
 * .why = enables isolated test artifacts without cleanup
 */
const genTempDir = async (): Promise<string> => {
  const testUuid = getUuid();
  const tempDir = resolve(process.cwd(), `src/.test/assets/.temp/${testUuid}`);
  await mkdir(tempDir, { recursive: true });
  return tempDir;
};

/**
 * .what = creates an isolated wish file for a test
 * .why = ensures stable resources within a single test while maintaining test isolation
 */
const createIsolatedWishFile = async (): Promise<string> => {
  const tempDir = resolve(process.cwd(), '.test/.temp');
  const wishPath = resolve(tempDir, `wish-${getUuid()}.ts`);

  // ensure temp directory exists
  if (!existsSync(tempDir)) {
    await mkdir(tempDir, { recursive: true });
  }

  const exid1 = getUuid();
  const exid2 = getUuid();

  const wishContent = `
import { DomainEntity } from 'domain-objects';
import { DeclastructProvider } from '@/src/domain.objects/DeclastructProvider';
import { DemoResource, demoProvider } from '@/src/.test/assets/providers/demo.provider';

export const getResources = async (): Promise<DomainEntity<any>[]> => {
  return [
    DemoResource.as({ exid: '${exid1}', name: 'First Resource' }),
    DemoResource.as({ exid: '${exid2}', name: 'Second Resource' }),
  ];
};

export const getProviders = async (): Promise<DeclastructProvider<any, any>[]> => {
  return [demoProvider];
};
`;

  await writeFile(wishPath, wishContent, 'utf-8');
  return wishPath;
};

describe('executeApplyCommand', () => {
  const planFilePath = resolve(
    process.cwd(),
    'src/.test/assets/apply.test.json',
  );

  afterEach(async () => {
    // cleanup plan file after each test
    if (existsSync(planFilePath)) {
      await rm(planFilePath);
    }
  });

  it('should apply changes from a valid plan file', async () => {
    // create isolated wish file for this test
    const wishFilePath = await createIsolatedWishFile();

    // first generate a plan
    await executePlanCommand({
      wishFilePath,
      planFilePath,
      snapFilePath: null,
    });

    // verify plan was created
    expect(existsSync(planFilePath)).toBe(true);

    // now apply the plan
    await executeApplyCommand({ planFilePath });

    // verify plan still exists after apply
    expect(existsSync(planFilePath)).toBe(true);

    // read plan to verify structure
    const planJson = await readFile(planFilePath, 'utf-8');
    const plan = new DeclastructPlan(JSON.parse(planJson));

    // verify plan has changes
    expect(plan.changes.length).toBe(2);
  });

  it('should throw when plan file does not exist', async () => {
    const nonexistentPlanPath = resolve(__dirname, 'nonexistent-plan.json');

    await expect(
      executeApplyCommand({ planFilePath: nonexistentPlanPath }),
    ).rejects.toThrow(BadRequestError);
  });

  it('should throw when wish file referenced in plan does not exist', async () => {
    // create plan with invalid wish path
    const invalidPlan = {
      hash: 'test-hash',
      createdAt: new Date().toISOString(),
      wish: { uri: '/nonexistent/wish.ts' },
      changes: [],
    };

    await writeFile(planFilePath, JSON.stringify(invalidPlan, null, 2));

    await expect(executeApplyCommand({ planFilePath })).rejects.toThrow(
      BadRequestError,
    );
  });

  it('should throw when wish file does not export getResources', async () => {
    const badWishPath = resolve(
      process.cwd(),
      'src/.test/assets/bad-apply-wish.ts',
    );

    // create bad wish file
    await writeFile(badWishPath, 'export const foo = "bar";', 'utf-8');

    // create plan pointing to bad wish
    const invalidPlan = {
      hash: 'test-hash',
      createdAt: new Date().toISOString(),
      wish: { uri: badWishPath },
      changes: [],
    };

    await writeFile(planFilePath, JSON.stringify(invalidPlan, null, 2));

    await expect(executeApplyCommand({ planFilePath })).rejects.toThrow(
      BadRequestError,
    );

    // cleanup
    await rm(badWishPath);
  });

  it('should successfully apply multiple CREATE actions', async () => {
    // create isolated wish file for this test
    const wishFilePath = await createIsolatedWishFile();

    // generate plan
    await executePlanCommand({
      wishFilePath,
      planFilePath,
      snapFilePath: null,
    });

    // spy on console to verify logging
    const logSpy = jest.spyOn(console, 'info');

    // apply changes
    await executeApplyCommand({ planFilePath });

    // verify success logging occurred
    const logCalls = logSpy.mock.calls.map((call) => call.join(' '));
    const successLogs = logCalls.filter((log) => log.includes('✔'));

    // should have logged success for each CREATE action
    expect(successLogs.length).toBeGreaterThan(0);

    // cleanup spy
    logSpy.mockRestore();
  });

  it('should handle KEEP actions without errors', async () => {
    // create isolated wish file for this test
    const wishFilePath = await createIsolatedWishFile();

    // generate initial plan
    await executePlanCommand({
      wishFilePath,
      planFilePath,
      snapFilePath: null,
    });

    // apply changes
    await executeApplyCommand({ planFilePath });

    // generate new plan (should now show KEEP actions)
    await rm(planFilePath);
    await executePlanCommand({
      wishFilePath,
      planFilePath,
      snapFilePath: null,
    });

    // read new plan
    const planJson = await readFile(planFilePath, 'utf-8');
    const plan = new DeclastructPlan(JSON.parse(planJson));

    // verify we have KEEP actions
    const keepActions = plan.changes.filter((c) => c.action === 'KEEP');
    expect(keepActions.length).toBe(2);

    // apply again (should handle KEEP without errors)
    await executeApplyCommand({ planFilePath });
  });

  it('should throw when plan is stale', async () => {
    // create isolated wish file for this test
    const wishFilePath = await createIsolatedWishFile();

    // generate initial plan
    await executePlanCommand({
      wishFilePath,
      planFilePath,
      snapFilePath: null,
    });

    // modify the plan's hash to make it stale
    const planJson = await readFile(planFilePath, 'utf-8');
    const plan = JSON.parse(planJson);
    plan.hash = 'stale-hash-that-wont-match';

    await writeFile(planFilePath, JSON.stringify(plan, null, 2));

    // applying stale plan should throw
    await expect(executeApplyCommand({ planFilePath })).rejects.toThrow(
      BadRequestError,
    );
  });

  describe('yolo mode (--plan yolo)', () => {
    it('should apply changes directly from wish file without plan file', async () => {
      // create isolated wish file for this test
      const wishFilePath = await createIsolatedWishFile();

      // spy on console to verify yolo logging
      const logSpy = jest.spyOn(console, 'info');

      // apply in yolo mode (no plan file needed)
      await executeApplyCommand({ planFilePath: 'yolo', wishFilePath });

      // verify yolo mode logging occurred
      const logCalls = logSpy.mock.calls.map((call) => call.join(' '));
      expect(logCalls.some((log) => log.includes('yolo'))).toBe(true);
      expect(logCalls.some((log) => log.includes('🤙'))).toBe(true);

      // cleanup spy
      logSpy.mockRestore();
    });

    it('should throw when --wish is not provided with --plan yolo', async () => {
      await expect(
        executeApplyCommand({ planFilePath: 'yolo' }),
      ).rejects.toThrow(BadRequestError);
    });

    it('should throw when wish file does not exist in yolo mode', async () => {
      await expect(
        executeApplyCommand({
          planFilePath: 'yolo',
          wishFilePath: '/nonexistent/wish.ts',
        }),
      ).rejects.toThrow(BadRequestError);
    });

    it('should skip staleness validation in yolo mode', async () => {
      // create isolated wish file for this test
      const wishFilePath = await createIsolatedWishFile();

      // first apply to create resources
      await executeApplyCommand({ planFilePath: 'yolo', wishFilePath });

      // apply again - should succeed without staleness check
      // (in standard mode with stale plan this would fail)
      await executeApplyCommand({ planFilePath: 'yolo', wishFilePath });
    });

    it('should handle CREATE actions in yolo mode', async () => {
      // create isolated wish file for this test
      const wishFilePath = await createIsolatedWishFile();

      // spy on console to verify CREATE logging
      const logSpy = jest.spyOn(console, 'info');

      // apply in yolo mode
      await executeApplyCommand({ planFilePath: 'yolo', wishFilePath });

      // verify CREATE logging occurred (plan phase + apply phase = 4 total, 2 per phase)
      const logCalls = logSpy.mock.calls.map((call) => call.join(' '));
      const createLogs = logCalls.filter((log) => log.includes('CREATE'));
      expect(createLogs.length).toBeGreaterThanOrEqual(2);

      // cleanup spy
      logSpy.mockRestore();
    });

    it('should handle KEEP actions in yolo mode', async () => {
      // create isolated wish file for this test
      const wishFilePath = await createIsolatedWishFile();

      // first apply to create resources
      await executeApplyCommand({ planFilePath: 'yolo', wishFilePath });

      // spy on console to verify KEEP logging
      const logSpy = jest.spyOn(console, 'info');

      // apply again - should show KEEP actions
      await executeApplyCommand({ planFilePath: 'yolo', wishFilePath });

      // verify KEEP logging occurred (plan phase + apply phase = 4 total, 2 per phase)
      const logCalls = logSpy.mock.calls.map((call) => call.join(' '));
      const keepLogs = logCalls.filter((log) => log.includes('KEEP'));
      expect(keepLogs.length).toBeGreaterThanOrEqual(2);

      // cleanup spy
      logSpy.mockRestore();
    });
  });

  it('should throw when neither --plan nor --wish is provided', async () => {
    await expect(executeApplyCommand({})).rejects.toThrow(BadRequestError);
  });

  describe('del() support', () => {
    it('should apply DESTROY action for resources marked with del()', async () => {
      const tempDir = await genTempDir();
      const testExid = getUuid();
      const planFilePath = resolve(tempDir, 'plan.json');

      // clone fixtures with test-scoped exid
      const setupWishFilePath = await cloneFixtureWithExid({
        fixturePath: resolve(
          process.cwd(),
          'src/.test/assets/wish-for-del.fixture.ts',
        ),
        tempDir,
        exid: testExid,
      });
      const delWishFilePath = await cloneFixtureWithExid({
        fixturePath: resolve(
          process.cwd(),
          'src/.test/assets/wish-with-del.fixture.ts',
        ),
        tempDir,
        exid: testExid,
      });

      // step 1: create resource first
      await executePlanCommand({
        wishFilePath: setupWishFilePath,
        planFilePath,
        snapFilePath: null,
      });
      await executeApplyCommand({ planFilePath });

      // step 2: plan and apply deletion
      await executePlanCommand({
        wishFilePath: delWishFilePath,
        planFilePath,
        snapFilePath: null,
      });

      const planJson = await readFile(planFilePath, 'utf-8');
      const plan = new DeclastructPlan(JSON.parse(planJson));
      expect(plan.changes[0]!.action).toBe('DESTROY');

      // apply deletion
      await executeApplyCommand({ planFilePath });

      // step 3: verify resource is gone - plan again without del()
      await executePlanCommand({
        wishFilePath: setupWishFilePath,
        planFilePath,
        snapFilePath: null,
      });

      const verifyPlanJson = await readFile(planFilePath, 'utf-8');
      const verifyPlan = new DeclastructPlan(JSON.parse(verifyPlanJson));

      // should need to CREATE again since resource was deleted
      expect(verifyPlan.changes[0]!.action).toBe('CREATE');
    });

    it('should handle del() in yolo mode', async () => {
      const tempDir = await genTempDir();
      const testExid = getUuid();

      // clone fixtures with test-scoped exid
      const setupWishFilePath = await cloneFixtureWithExid({
        fixturePath: resolve(
          process.cwd(),
          'src/.test/assets/wish-for-del.fixture.ts',
        ),
        tempDir,
        exid: testExid,
      });
      const delWishFilePath = await cloneFixtureWithExid({
        fixturePath: resolve(
          process.cwd(),
          'src/.test/assets/wish-with-del.fixture.ts',
        ),
        tempDir,
        exid: testExid,
      });

      // step 1: create resource in yolo mode
      await executeApplyCommand({
        planFilePath: 'yolo',
        wishFilePath: setupWishFilePath,
      });

      // step 2: delete in yolo mode using del()
      const logSpy = jest.spyOn(console, 'info');

      await executeApplyCommand({
        planFilePath: 'yolo',
        wishFilePath: delWishFilePath,
      });

      // verify DESTROY was logged
      const logCalls = logSpy.mock.calls.map((call) => call.join(' '));
      expect(logCalls.some((log) => log.includes('DESTROY'))).toBe(true);

      logSpy.mockRestore();
    });
  });
});
