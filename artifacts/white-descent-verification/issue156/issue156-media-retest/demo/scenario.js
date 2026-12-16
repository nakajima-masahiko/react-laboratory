async page => {
 await page.getByRole('button',{name:'滑走をはじめる'}).waitFor();
 await page.waitForTimeout(2000); // presentation hold after locator readiness
 await page.getByRole('button',{name:'滑走をはじめる'}).click();
 await page.waitForFunction(()=>Number(document.querySelector('[data-testid="wd-speed"]')?.textContent)>10);
 try {
  await page.keyboard.down('KeyA');await page.waitForTimeout(2500);await page.keyboard.up('KeyA');
  await page.keyboard.down('KeyD');await page.waitForTimeout(3500);await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyW');await page.waitForTimeout(6000);await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyS');await page.waitForTimeout(4500);await page.keyboard.up('KeyS');
  await page.getByRole('button',{name:'一時停止',exact:true}).click();
  await page.getByRole('button',{name:'滑走を再開'}).waitFor();await page.waitForTimeout(1500);
  await page.getByRole('button',{name:'滑走を再開'}).click();await page.waitForTimeout(7000);
 } finally {for(const key of ['KeyA','KeyD','KeyW','KeyS'])await page.keyboard.up(key);}
}