import { readdirSync, readFileSync } from 'fs';
import { builtinModules } from 'module';
import { join, relative } from 'path';
import { given, then, when } from 'test-fns';

/**
 * .what = the package name of one import specifier
 * .why = `@scope/pkg/sub` and `pkg/sub` both import from one installed package
 */
const asPackageName = (input: { specifier: string }): string =>
  input.specifier.startsWith('@')
    ? input.specifier.split('/').slice(0, 2).join('/')
    : input.specifier.split('/')[0]!;

/**
 * .what = whether an import specifier names an installed package
 * .why = relative paths, the `@/` alias, and node builtins install from no package
 */
const isPackageSpecifier = (input: { specifier: string }): boolean =>
  !input.specifier.startsWith('.') &&
  !input.specifier.startsWith('@/') &&
  !input.specifier.startsWith('node:') &&
  !builtinModules.includes(asPackageName(input));

/**
 * .what = the package names that published code imports, from its source
 * .why = a consumer installs only `dependencies`; any package the shipped code loads must sit there
 * .note = excludes test files and test assets, as tsconfig.build.json does
 */
const getAllPackagesImportedByShippedSource = (input: {
  srcDir: string;
}): string[] => {
  // list the shipped source files
  const filesShipped = readdirSync(input.srcDir, {
    recursive: true,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
    .filter((entry) => !entry.name.endsWith('.test.ts'))
    .filter(
      (entry) =>
        !relative(input.srcDir, entry.parentPath)
          .split(/[\\/]/)
          .includes('.test'),
    );

  // extract each import specifier
  const specifiers = filesShipped.flatMap((entry) =>
    Array.from(
      readFileSync(join(entry.parentPath, entry.name), 'utf-8').matchAll(
        /(?:from\s+|import\s*\(\s*|require\s*\(\s*|^import\s+)['"]([^'"]+)['"]/gm,
      ),
      (match) => match[1]!,
    ),
  );

  // reduce to the distinct package names
  const packages = Array.from(
    specifiers.filter((specifier) => isPackageSpecifier({ specifier })),
    (specifier) => asPackageName({ specifier }),
  );
  return [...new Set(packages)].sort();
};

describe('dependencies', () => {
  given('the published package.json and its shipped source', () => {
    const repoRoot = join(__dirname, '..', '..');
    const pkg: {
      dependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
      private?: boolean;
    } = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf-8'));
    const shipped = new Set([
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.peerDependencies ?? {}),
    ]);

    when('the source imports a package', () => {
      then('each imported package is a dependency or peer dependency', () => {
        const imported = getAllPackagesImportedByShippedSource({
          srcDir: join(repoRoot, 'src'),
        });
        const absent = imported.filter((name) => !shipped.has(name));
        expect(imported).toContain('rhachet-artifact-git'); // proves the scan reads real imports
        expect(absent).toEqual([]);
      });
    });

    when('the bin runs under a shebang interpreter', () => {
      then('the interpreter is a dependency', () => {
        const binRun = readFileSync(join(repoRoot, 'bin', 'run'), 'utf-8');
        const interpreter = binRun.match(/^#!\/usr\/bin\/env\s+(\S+)/)?.[1];
        expect(interpreter).toEqual('tsx');
        expect(shipped.has(interpreter!)).toEqual(true);
      });
    });

    when('the package is published to npm', () => {
      then('it is declared public', () => {
        expect(pkg.private).toEqual(false);
      });
    });
  });
});
