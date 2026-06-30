import * as path from 'path';
import * as fs from 'fs';
import Mocha from 'mocha';

export function run(): Promise<void> {
  const mocha = new Mocha({
    ui: 'tdd',
    color: true
  });

  const testsRoot = __dirname;

  // Simple recursive function to find all *.test.js files in the suite
  const findTestFiles = (dir: string): string[] => {
    let testFiles: string[] = [];
    const list = fs.readdirSync(dir);
    for (const file of list) {
      const fullPath = path.join(dir, file);
      const stat = fs.statSync(fullPath);
      if (stat.isDirectory()) {
        testFiles = testFiles.concat(findTestFiles(fullPath));
      } else if (file.endsWith('.test.js')) {
        testFiles.push(fullPath);
      }
    }
    return testFiles;
  };

  return new Promise((c, e) => {
    try {
      const files = findTestFiles(testsRoot);
      for (const file of files) {
        mocha.addFile(file);
      }

      mocha.run((failures) => {
        if (failures > 0) {
          e(new Error(`${failures} tests failed.`));
        } else {
          c();
        }
      });
    } catch (err) {
      e(err);
    }
  });
}
