import { test, expect } from '@playwright/test';
import { EnvironmentHelper } from './utils/environment-helper.js';

/**
 * Document Intelligence (FSI) E2E UI tests.
 *
 * The app is a Next.js 15 / React 19 frontend (LeafyGreen) whose real value is
 * the multi-step journey: pick a use case -> pick data sources -> sync (trigger
 * a LangGraph ingestion pipeline backed by Atlas Search + Vector Search, AWS
 * Bedrock, Voyage AI) -> ask questions with agentic RAG -> review citations.
 *
 * Frontend-only steps (FS-DI-01..05) run with no backend: rendering, client-side
 * navigation, and the default source selection state. The sync and Q&A steps
 * (FS-DI-06, FS-DI-07) drive the real backend and are intended for the staged
 * CI job where Atlas + Bedrock + Voyage wiring is live; they are skipped when a
 * beforeAll probe through the frontend proxy finds no reachable backend, so a
 * local run without the AI stack stays fast and green. AI output is
 * non-deterministic, so FS-DI-07 asserts only that an answer rendered (the
 * "Start New Chat" control appears once a real exchange happened), never exact
 * answer text (QA rule 4).
 *
 * Locators: the app uses LeafyGreen UI with virtually no data-testid. Use-case
 * cards render as LeafyGreen <Card onClick> — a plain <div>, NOT a button
 * (as="div" is the default and there is no ARIA role), so they are selected by
 * clicking their visible <h3> title. Data-source "cards" are <div>s with an
 * onClick, also role-less; they are selected by default so no click is needed
 * for the happy path. getByText is used only for read-only assertions, never to
 * trigger an interaction.
 */

const APP_KEY = 'document-intelligence-ui';

test.describe('Document Intelligence - E2E User Workflows', () => {
  let frontendUrl;
  let backendReady = false;

  test.beforeAll(async () => {
    const appName = process.env.APP_NAME || APP_KEY;
    const envName = process.env.ENV_NAME || 'local';
    frontendUrl = EnvironmentHelper.getFrontendUrl(appName, envName);

    // Probe the real backend through the frontend proxy: the AI ingestion + Q&A
    // tests (FS-DI-06/07) need the FastAPI backend and Atlas/Bedrock/Voyage. The
    // proxy returns non-OK (or throws) fast when the backend is down, so the
    // probe also never hangs a local run.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(
        `${frontendUrl.replace(/\/$/, '')}/api/qa/persona?use_case=credit_rating&industry=fsi`,
        { signal: controller.signal }
      );
      backendReady = res.ok;
    } catch {
      backendReady = false;
    } finally {
      clearTimeout(timer);
    }
  });

  test.beforeEach(async ({ page, context }) => {
    await context.clearCookies();
    await page.goto(frontendUrl);
    await page.waitForLoadState('networkidle');
  });

  test.afterEach(async ({ page, context }) => {
    try {
      const pages = context.pages();
      await Promise.all(
        pages
          .filter(p => p !== page && !p.isClosed())
          .map(p => p.close())
      );
      await Promise.all([context.clearCookies(), context.clearPermissions()]);
      // Only clear storage on a real http(s) document — after a failed goto the
      // page sits on a chromium error page where localStorage is inaccessible
      // and evaluate would throw a SecurityError.
      if (!page.isClosed() && /^https?:/.test(page.url())) {
        await page.evaluate(() => {
          localStorage.clear();
          sessionStorage.clear();
        });
      }
    } catch (error) {
      console.warn('Cleanup error in afterEach:', error.message);
    }
  });

  const url = path => `${frontendUrl.replace(/\/$/, '')}${path}`;

  // Seed SelectionContext from localStorage so the app renders the Document
  // Intelligence screen without walking the use-case/sources clicks (used by the
  // assistant-shell tests).
  const seedSelection = async (page, useCase, sources = ['@local']) => {
    await page.addInitScript(
      ({ useCase, sources }) => {
        localStorage.setItem('selectedUseCase', useCase);
        localStorage.setItem('selectedSources', JSON.stringify(sources));
      },
      { useCase, sources }
    );
    await page.goto(url('/document-intelligence'));
    await page.waitForLoadState('networkidle');
  };

  test('FS-DI-01: Landing Page Redirects to Use Case Selection', async ({ page }) => {
    // Landing page ("/") has no content of its own — it clears selection and
    // routes straight to the use-case step.
    await expect(page).toHaveURL(url('/use-case'));
    await expect(page.getByRole('heading', { name: 'Choose a Use Case', level: 1 })).toBeVisible();
  });

  test('FS-DI-02: Use Case Page Renders the FSI Options and a Disabled Continue', async ({ page }) => {
    // Assert initial page state
    await expect(page.getByRole('heading', { name: 'Choose a Use Case', level: 1 })).toBeVisible();
    await expect(
      page.getByText('From the options below choose the financial use case that best aligns with what you want to showcase.')
    ).toBeVisible();

    // Five FSI use cases; each renders as a LeafyGreen Card (a div) whose child
    // <h3> carries the title, so assert the heading directly.
    await expect(
      page.getByRole('heading', { name: 'Companies Credit Rating and Market Research', level: 3 })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Exception Handling in Payment Processing', level: 3 })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'AI-Powered Investment Research Summarization', level: 3 })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Client Onboarding KYC Document Review', level: 3 })
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Loan Origination Document Intelligence', level: 3 })
    ).toBeVisible();

    // Continue is inert until a card is selected.
    await expect(page.getByRole('button', { name: 'Continue with Selection' })).toBeDisabled();
  });

  test('FS-DI-03: Selecting a Use Case Enables Continue and Navigates to Sources', async ({ page }) => {
    // Act — select the credit rating card by its <h3> title (Card is a div, so
    // there is no role="button"; clicking the heading bubbles to the card onClick).
    await page
      .getByRole('heading', { name: 'Companies Credit Rating and Market Research', level: 3 })
      .click();

    // Assert — Continue is now enabled
    await expect(page.getByRole('button', { name: 'Continue with Selection' })).toBeEnabled();

    // Act — continue to the sources step
    await page.getByRole('button', { name: 'Continue with Selection' }).click();

    // Assert — reached the sources step
    await expect(page).toHaveURL(url('/sources'));
    await expect(page.getByRole('heading', { name: 'Set-up your Sources', level: 1 })).toBeVisible();
  });

  test('FS-DI-04: Sources Page Default State (all selected, sync enabled, continue disabled)', async ({ page }) => {
    // Navigate through the real flow rather than a direct /sources URL: the
    // sources page redirects to /use-case when no use case is in context, and
    // that check races the provider's localStorage load on a hard navigation.
    await page.goto(url('/use-case'));
    await page.waitForLoadState('networkidle');
    await page
      .getByRole('heading', { name: 'Companies Credit Rating and Market Research', level: 3 })
      .click();
    await page.getByRole('button', { name: 'Continue with Selection' }).click();
    await expect(page.getByRole('heading', { name: 'Set-up your Sources', level: 1 })).toBeVisible();

    // All three data sources are selected by default.
    await expect(page.getByText('Connect with a local drive')).toBeVisible();
    await expect(page.getByText('Connect with S3')).toBeVisible();
    await expect(page.getByText('Connect with Google Drive')).toBeVisible();
    await expect(page.getByLabel('Select All Sources')).toBeChecked();

    // Sync Sources is enabled (a source is selected), Continue is gated until a
    // completed ingestion enables it.
    await expect(page.getByRole('button', { name: 'Sync Sources' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeDisabled();
    await expect(
      page.getByText('Select at least one source, then click "Sync Sources" to start ingestion.')
    ).toBeVisible();
  });

  test('FS-DI-05: Document Intelligence Renders the Assistant and Q&A Interface', async ({ page }) => {
    await seedSelection(page, 'credit_rating');

    // Sidebar (documents panel)
    await expect(page.getByRole('heading', { name: 'Available Documents', level: 2 })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add a local file' })).toBeVisible();

    // Assistant header shows the formatted use case
    await expect(page.getByRole('heading', { name: 'Document Assistant', level: 2 })).toBeVisible();
    await expect(page.getByText('Available for Credit Rating')).toBeVisible();

    // Global controls present on this step. `Open` needs exact:true — in dev mode
    // Next.js injects Dev Tools buttons named "Open Next.js Dev Tools" and
    // "Open issues overlay", so the bare substring matches 3 elements.
    await expect(page.getByRole('button', { name: 'Start Over' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open', exact: true })).toBeVisible(); // Scheduled Report

    // Q&A input + quick questions are always rendered (their enabled/disabled
    // state depends on whether documents are loaded, which is backend-dependent).
    await expect(page.getByRole('heading', { name: 'Quick Questions', level: 3 })).toBeVisible();
    await expect(page.getByPlaceholder('Type your question')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ask' })).toBeVisible();

    // The quick-question control renders as a <select> dropdown below the 2000px
    // breakpoint (which the Desktop Chrome viewport always is) — assert it's the
    // combobox, not a button grid.
    await expect(page.getByRole('combobox', { name: 'Quick questions' })).toBeVisible();
  });

  test('FS-DI-06: Syncing Sources Completes Ingestion and Continue Opens Document Intelligence', async ({ page }) => {
    test.skip(!backendReady, 'Backend not reachable — FS-DI-06 needs the FastAPI + Atlas + Bedrock + Voyage stack.');
    test.setTimeout(240_000); // ingestion runs a LangGraph agent pipeline

    // Navigate the real flow to the sources step
    await page.goto(url('/use-case'));
    await page.waitForLoadState('networkidle');
    await page
      .getByRole('heading', { name: 'Companies Credit Rating and Market Research', level: 3 })
      .click();
    await page.getByRole('button', { name: 'Continue with Selection' }).click();
    await expect(page.getByRole('heading', { name: 'Set-up your Sources', level: 1 })).toBeVisible();

    // Act — start ingestion; the button flips to "Syncing…" and logs stream
    await page.getByRole('button', { name: 'Sync Sources' }).click();

    // Assert — Continue becomes enabled once ingestion completes (logs must
    // contain a "completed successfully" line). Auto-waits up to the timeout.
    await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeEnabled({
      timeout: 180_000,
    });

    // Act — proceed to the main screen
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    // Assert — Document Intelligence renders
    await expect(page).toHaveURL(url('/document-intelligence'));
    await expect(page.getByRole('heading', { name: 'Document Assistant', level: 2 })).toBeVisible();
  });

  test('FS-DI-07: Asking a Question Renders an AI Answer', async ({ page }) => {
    test.skip(!backendReady, 'Backend not reachable — FS-DI-07 needs the FastAPI + Atlas + Bedrock + Voyage stack.');
    test.setTimeout(120_000);
    await seedSelection(page, 'credit_rating');

    // "What can you do for me?" is a general question the assistant answers even
    // before any document is selected, so it is a reliable trigger. On the Desktop
    // Chrome viewport (< 2000px) the quick-question control is a <select>
    // dropdown (option value = the question id "capabilities"), not a button grid.
    await expect(page.getByRole('combobox', { name: 'Quick questions' })).toBeVisible();

    // Act — ask the general question via the dropdown
    await page.getByRole('combobox', { name: 'Quick questions' }).selectOption('capabilities');

    // Assert — an assistant response rendered. "Start New Chat" only appears once
    // at least one user/assistant exchange is in the conversation, which is the
    // non-deterministic-safe signal that an answer was produced.
    await expect(page.getByRole('button', { name: 'Start New Chat' })).toBeVisible({
      timeout: 90_000,
    });
  });
});
