import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  const item = {
    id: '00000000-0000-4000-8000-000000000001',
    kind: 'program',
    slug: 'share-eat',
    title: 'Program contoh',
    summary: 'Konten contoh untuk menguji navigasi dan posisi scroll.',
    paragraphs: ['Konten contoh untuk pengujian navigasi.'],
    activityStatus: 'planning',
    demo: true,
    updatedAt: '2026-10-03T00:00:00Z',
  }
  await page.route('**/api/v1/public/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/settings')) {
      await route.fulfill({
        json: {
          name: 'Shareat',
          demo: true,
          siteUrl: url.origin,
          contact: null,
        },
      })
    } else if (url.pathname.endsWith('/home')) {
      await route.fulfill({
        json: { programs: [item], initiatives: [], stories: [], faqs: [] },
      })
    } else if (url.pathname.endsWith('/content')) {
      await route.fulfill({
        json: {
          items: [{ ...item, kind: url.searchParams.get('kind') }],
          page: 1,
          pages: 1,
          total: 1,
        },
      })
    } else if (url.pathname.includes('/page/')) {
      await route.fulfill({
        json: { ...item, kind: 'page', slug: url.pathname.split('/').at(-1) },
      })
    } else {
      await route.continue()
    }
  })
  // Enter through a database-independent SSR page before mocking public API calls.
  await page.goto('/admin/login', { waitUntil: 'networkidle' })
  await page.getByRole('link', { name: 'Website', exact: true }).click()
  await expect(page.locator('.hero')).toBeVisible()
})

for (const width of [390, 1440]) {
  test(`navbar resets the viewport consistently at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 })
    let previousScroll = 0

    for (const [label, path] of [
      ['Program', '/program'],
      ['Inisiatif', '/inisiatif'],
      ['Tentang kami', '/tentang'],
      ['Cerita', '/cerita'],
      ['Transparansi', '/transparansi'],
    ]) {
      await page.evaluate(() =>
        window.scrollTo({ top: 500, behavior: 'instant' }),
      )
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(500)

      if (width < 1024) {
        await page.getByRole('button', { name: 'Buka menu navigasi' }).click()
      }
      const link = page
        .getByRole('navigation', {
          name: width < 1024 ? 'Navigasi seluler' : 'Navigasi utama',
          exact: true,
        })
        .getByRole('link', { name: label, exact: true })
      await link.evaluate((element) => {
        element.addEventListener(
          'click',
          () => {
            document.documentElement.dataset.navigationScroll = String(scrollY)
          },
          { once: true, capture: true },
        )
      })
      await link.click()
      previousScroll = Number(
        await page.locator('html').getAttribute('data-navigation-scroll'),
      )

      await expect(page).toHaveURL(new RegExp(`${path}$`))
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
      await expect(page.locator('h1')).toBeInViewport()
      await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto')
      await expect(page.getByRole('dialog')).not.toBeVisible()
    }

    await page.goBack()
    await expect(page).toHaveURL(/\/cerita$/)
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(previousScroll)
    await page.goForward()
    await expect(page).toHaveURL(/\/transparansi$/)
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  })
}
