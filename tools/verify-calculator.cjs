const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{const browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent('<button data-calculator-toggle>Calculator</button>');await page.addStyleTag({path:'app/calculator.css'});await page.addScriptTag({path:'app/calculator.js'});
 await page.click('[data-calculator-toggle]');const panel=page.locator('.calculator-window');assert.ok(await panel.isVisible());
 await page.waitForTimeout(3000);const frame=page.frameLocator('iframe[title*="graphing"]');await frame.locator('.dcg-graph-outer').first().waitFor({timeout:10000});
 console.log('Official graphing calculator embedded.');
 await frame.locator('.dcg-mq-editable-field').first().click();await page.keyboard.type('y=x^2');await page.keyboard.press('Enter');
 await page.locator('iframe[title*="graphing"]').evaluate(el=>window.testCalculatorFrame=el);
 const before=await panel.boundingBox(),title=page.locator('#calculator-title');let box=await title.boundingBox();await page.mouse.move(box.x+70,box.y+8);await page.mouse.down();await page.mouse.move(box.x-50,box.y+88,{steps:10});await page.mouse.up();const moved=await panel.boundingBox();assert.ok(moved.x<before.x&&moved.y>before.y);
 const handle=page.locator('.resize-se');box=await handle.boundingBox();await page.mouse.move(box.x+8,box.y+8);await page.mouse.down();await page.mouse.move(box.x+88,box.y+78,{steps:10});await page.mouse.up();const resized=await panel.boundingBox();assert.ok(resized.width>moved.width+60&&resized.height>moved.height+50);
 await page.click('[data-calc-mode=scientific]');await page.frameLocator('iframe[title*="scientific"]').getByText('College Board Version',{exact:true}).first().waitFor({timeout:10000});assert.equal(await page.locator('iframe').count(),2);
 await page.click('[data-calc-mode=graphing]');assert.ok(await page.locator('iframe[title*="graphing"]').isVisible());assert.equal(await page.locator('iframe').count(),2,'Tabs preserve calculator frames');
 await page.click('[data-calc-close]');assert.equal(await panel.isVisible(),false);await page.click('[data-calculator-toggle]');assert.equal(await page.locator('iframe[title*="graphing"]').evaluate(el=>el===window.testCalculatorFrame),true);
 assert.ok((await frame.locator('.dcg-expressionitem').first().innerText()).includes('x'),'Entered expression survives switching and reopening');
 await title.focus();const pos=await panel.boundingBox();await page.keyboard.press('ArrowLeft');assert.ok((await panel.boundingBox()).x<pos.x);
 await page.click('[data-calc-maximize]');assert.equal(Math.round((await panel.boundingBox()).width),1424);await page.click('[data-calc-maximize]');
 await page.screenshot({path:'tmp/calculator-desktop.png'});
 await page.setViewportSize({width:390,height:844});const mobile=await panel.boundingBox();assert.ok(mobile.x>=0&&mobile.x+mobile.width<=390&&mobile.y+mobile.height<=844);await page.screenshot({path:'tmp/calculator-mobile.png'});
 await page.evaluate(()=>{const d=document.createElement('dialog');d.textContent='Paused';document.body.append(d);d.showModal();});assert.equal(await panel.isVisible(),false);await page.evaluate(()=>document.querySelector('dialog').remove());assert.ok(await panel.isVisible());
 await page.locator('[data-calc-close]').focus();await page.keyboard.press('Escape');assert.equal(await panel.isVisible(),false);
 assert.deepEqual(errors,[]);console.log('PASS: official graphing/scientific calculators, drag, manual resize, keyboard movement, maximize/restore, close/reopen and tab persistence, mobile bounds, pause behavior.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});


