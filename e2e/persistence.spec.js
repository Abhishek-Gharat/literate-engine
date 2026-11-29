import { test, expect } from '@playwright/test'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PROJECT_NAME = `Test Project E2E ${Date.now()}`

test.describe('Persistence Happy Path', () => {
  test('create project, upload files, analyze, save run, reload and restore architecture', async ({ page }) => {
    await page.goto('/')
    await page.waitForSelector('.rv-app-shell')

    // Create project from the new global shell.
    await page.locator('.rv-project-button').click()
    await page.getByTestId('new-project-button').click()
    await expect(page.locator('text=Create New Project')).toBeVisible()
    await page.getByTestId('project-name-input').fill(PROJECT_NAME)
    await page.getByTestId('create-project-submit').click()
    await expect(page.locator('text=Create New Project')).not.toBeVisible()
    await expect(page.locator('.rv-project-button')).toContainText(PROJECT_NAME)

    // Upload through the New Analysis view.
    await page.getByRole('button', { name: /New analysis/i }).first().click()
    const fileInput = page.getByTestId('file-input')
    await expect(fileInput).toBeAttached()
    await fileInput.setInputFiles(path.join(__dirname, 'fixtures', 'test-component.jsx'))

    // Analysis succeeds and the app navigates to the architecture workspace.
    await expect(page.locator('.rv-workspace')).toBeVisible({ timeout: 30000 })
    await expect(page.locator('.react-flow')).toBeVisible({ timeout: 10000 })

    // A run was persisted: switch to Runs and assert it is listed.
    await page.locator('.rv-shell-nav button').filter({ hasText: 'Runs' }).first().click()
    const runItem = page.locator('[data-testid^="run-item-"]').first()
    await expect(runItem).toBeVisible({ timeout: 10000 })
    const restoredUrl = page.url()

    // Reload, restore the project from the URL and reopen architecture.
    await page.goto(restoredUrl)
    await page.waitForSelector('.rv-app-shell')
    await expect(page.locator('.rv-project-button')).toContainText(PROJECT_NAME)
    await page.locator('.rv-shell-nav button').filter({ hasText: 'Runs' }).first().click()
    await expect(page.locator('[data-testid^="run-item-"]').first()).toBeVisible({ timeout: 10000 })
    await page.locator('[data-testid^="run-item-"]').first().click()

    // Saved snapshot renders the architecture graph again.
    await expect(page.locator('.rv-workspace')).toBeVisible({ timeout: 10000 })
    await expect(page.locator('.react-flow')).toBeVisible({ timeout: 10000 })
  })
})
