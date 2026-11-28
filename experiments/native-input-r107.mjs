import assert from 'node:assert/strict';

// Qualify Chromium's requested input envelope before any application code runs.
// The pinned Playwright initialization sends this CDP command concurrently with
// viewport setup; send it once more after page initialization, then observe it.
export async function configureNativeInput(context, page, touch, scope) {
  assert.equal(page.url(), 'about:blank', 'Input setup must precede application navigation');
  const read = () => page.evaluate(() => ({
    maxTouchPoints: navigator.maxTouchPoints,
    coarsePointer: matchMedia('(pointer: coarse)').matches,
    anyCoarsePointer: matchMedia('(any-pointer: coarse)').matches,
    hoverNone: matchMedia('(hover: none)').matches
  }));
  const before = await read();
  const session = await context.newCDPSession(page);
  try {
    await session.send('Emulation.setTouchEmulationEnabled', touch ? { enabled: true, maxTouchPoints: 1 } : { enabled: false });
    await page.waitForFunction(expected =>
      navigator.maxTouchPoints === (expected ? 1 : 0) &&
      matchMedia('(pointer: coarse)').matches === expected &&
      matchMedia('(any-pointer: coarse)').matches === expected &&
      matchMedia('(hover: none)').matches === expected,
    touch, { timeout: 5000 });
    const after = await read();
    const receipt = { scope, requestedTouch: touch, before, after };
    console.log('NATIVE_INPUT ' + JSON.stringify(receipt));
    // Keep the CDP session attached through navigation; context.close owns it.
    return receipt;
  } catch (error) {
    console.log('NATIVE_INPUT_FAILURE ' + JSON.stringify({ scope, requestedTouch: touch, before, after: await read(), error: error.message }));
    throw error;
  }
}
