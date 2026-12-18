import { RuleTester } from "oxlint/plugins-dev";
import * as vitest from "vitest";

export function createRuleTester(): RuleTester {
  const registerSuite = vitest.describe;
  const registerTest = vitest.it;
  RuleTester.describe = (text, fn): void => {
    registerSuite(text, fn);
  };
  RuleTester.it = (text, fn): void => {
    registerTest(text, fn);
  };
  return new RuleTester();
}
