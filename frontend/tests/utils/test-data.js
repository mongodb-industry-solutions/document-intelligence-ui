/**
 * Shared test data and wait helpers for E2E tests.
 */

export class WaitUtils {
  static async waitForNetworkIdle(page, timeout = 30000) {
    return page.waitForLoadState('networkidle', { timeout });
  }
}
