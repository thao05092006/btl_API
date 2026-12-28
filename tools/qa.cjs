const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const server = http.createServer((req,res)=>{
  const file = req.url.slice(1).split('?')[0].replace(/^(js|css|html)\//,'');
  const type = /^(index|lich-phong|dat-phong|luu-tru|thanh-toan|buong-phong|bao-cao)\.html$/.test(file) ? 'text/html'
    : /^(app|dashboard|api|data|lich-phong|dat-phong|luu-tru|thanh-toan|buong-phong|bao-cao)\.js$/.test(file) ? 'text/javascript'
    : file==='styles.css' ? 'text/css' : null;
  if (!type) { console.error(req.url); res.writeHead(404).end(); return; }
  res.setHeader('content-type',type+'; charset=utf-8');
  res.end(fs.readFileSync((file.endsWith('.js')?'js/':file.endsWith('.css')?'css/':'html/')+file));
});
async function test(browser,width) {
  const p = await browser.newPage({viewport:{width,height:900}});
  p.setDefaultTimeout(4000);
  const errors=[];
  p.on('pageerror', e=>errors.push(e.message));
  p.on('response', r=>{if(r.status()>=400)errors.push(r.url())});
  await p.route(/^https:/,r=>r.fulfill({status:204}));
  const url='http://127.0.0.1:'+server.address().port+'/index.html';
  const click=s=>p.locator(s).first().click();
  const menu=async()=>{if(width<1024)await click('#mobile-menu-open')};
  const checkLayout=async label=>{
    const info=await p.evaluate(async()=>{
      const overflow=document.documentElement.scrollWidth>innerWidth;
      const dialog=document.querySelector('dialog[open]');
      let dialogClip=false;
      if(dialog){
        await Promise.all(dialog.getAnimations().map(a=>a.finished.catch(()=>{})));
        const r=dialog.getBoundingClientRect();
        dialogClip=r.left<-1||r.right>innerWidth+1||r.height>innerHeight+1;
      }
      return {overflow,scrollWidth:document.documentElement.scrollWidth,innerWidth,dialogClip};
    });
    assert(!info.overflow,label+' ('+width+'px) tràn ngang: '+info.scrollWidth+'>'+info.innerWidth);
    assert(!info.dialogClip,label+' ('+width+'px) lỗi Drawer tràn khung nhìn');
  };
  const role=async name=>{await menu();await click('[data-role-btn="'+name+'"]')};
  const submit=()=>click('dialog button[type=submit]');
  const metric=async value=>{
    assert.equal(await p.textContent('[data-metric=occupancy]'),value);
    assert.equal(await p.$eval('.metric-bar span',e=>e.style.width),value.replace(',','.'));
  };
  await p.route('**/data.js',route=>route.fulfill({
    contentType:'text/javascript; charset=utf-8',
    body:fs.readFileSync('js/data.js','utf8')+`
      HotelSeed.meta.now='2026-12-26T14:17:00+07:00';
      Object.assign(HotelSeed.db.folios.find(f=>f.id==='F4'), {
        late_fee:150000, surcharge:210000,
        items:[{service_id:'S3',name:'Nước ngọt',quantity:2,unit_price:30000,amount:60000}]
      });`
  }));
  await p.goto(url);
  const alert=p.locator('#day-detail-list .day-detail-item--alert');
  await alert.waitFor();
  assert.equal(await alert.locator('.day-detail-heading').textContent(),'3 phòng quá giờ');
  assert.equal(await alert.locator('button').count(),3);
  for(const [room,minutes] of [['104',137],['202',77],['301',17]]){
    assert((await alert.textContent()).includes('Phòng '+room+' đã quá giờ trả '+minutes+' phút'));
    await alert.locator('[data-open-stay="LT-'+room+'"]').click();
    assert((await p.textContent('label[for=stay-fee-select]')).includes(minutes+' phút'));
    if(room==='104'){
      for(const [fee,expected] of [['0','60.000 đ'],['150000','210.000 đ'],['0','60.000 đ']]){
        await p.selectOption('#stay-fee-select',fee);
        assert.equal(await p.textContent('.invoice-row:nth-child(2) span:last-child'),expected);
        assert.equal(await p.textContent('.invoice-row:last-child span:last-child'),expected);
      }
    }
    await click('#dialog-close-btn');
  }
  await p.unroute('**/data.js');
  await p.goto(url); await p.waitForSelector('#primary-cta-btn');
  await metric('75%');
  await menu(); await click('[data-module=rooms]');
  const dialog = p.locator('#dialog-body');
  const catalogButton = name => dialog.getByRole('button',{name,exact:true}).click();
  await catalogButton('Thêm phòng');
  await p.fill('#catalog-number','401');
  await p.fill('#catalog-floor','4');
  await submit(); await metric('69,2%');
  const card = number => dialog.locator('.schedule-room-item').filter({hasText:'Phòng '+number});
  await card('401').getByText('Sửa').click();
  await p.fill('#catalog-number','101');
  await submit();
  assert.match(await dialog.locator('[role=alert]').textContent(),/đã tồn tại/);
  await p.fill('#catalog-number','402');
  await submit();
  await card('402').getByText('Xóa').click();
  await catalogButton('Xác nhận xóa');
  await metric('75%');
  await catalogButton('Bảng giá');
  assert.match(await dialog.textContent(),/Tết Dương lịch/);
  await click('#dialog-close-btn');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.goto(url+'#lich-phong'); await p.reload();
  assert.equal(await p.locator('dialog li').count(),12);
  await click('#dialog-close-btn');
  await click('[data-chart-range="30"]');
  assert.equal(await p.locator('#chart-day-select option').count(),30);
  await click('#chart-prev-day'); await click('#jump-today-btn');
  await click('[data-sort-stays=checkoutTime]:visible');
  assert.equal(await p.textContent('#departures-tbody tr:first-child .col-time'),'14:00');
  await click('#primary-cta-btn');
  await p.selectOption('#stay-fee-select','0');
  assert.equal(await p.textContent('.invoice-row:last-child span:last-child'),'0 đ');
  await submit(); await metric('66,7%');
  assert.equal(await alert.count(),0);
  assert.match(await p.textContent('#day-detail-list'),/0 phòng quá giờ/);
  assert.match(await p.textContent('#day-detail-list'),/bằng hôm qua/);
  await p.goto(url+'#lich-phong'); await p.reload();
  assert.match(await p.textContent('#dialog-body'),/Chờ dọn/);
  await click('#dialog-close-btn');
  await click('[data-open-booking="DP-103"]');
  await p.selectOption('#booking-action-select','time');
  await p.fill('#booking-time-input','25:30'); await submit();
  assert(await p.isVisible('#booking-time-error'));
  await p.fill('#booking-time-input','16:30'); await submit();
  assert.match(await p.textContent('#arrivals-list li:first-child'),/204/);
  await role('Lễ tân');
  for(const id of ['DP-103','DP-204']){
    await click('[data-open-booking="'+id+'"]'); await submit();
  }
  await metric('83,3%');
  await p.goto(url+'?restore=1'); await metric('83,3%');
  await role('Kế toán'); await click('#hero-actions button');
  assert.equal(await p.locator('#stay-action-select').count(),0);
  await click('#dialog-close-btn'); await role('Khách');
  const vpTag = width >= 1024 ? 'desktop' : 'mobile';
  await checkLayout('index.html guest');
  if (width===1440 || width===390) await p.screenshot({path:'screenshots/qa-guest-portal-'+vpTag+'.png',fullPage:true});
  await click('#hero-actions a');
  assert.equal(await p.locator('dialog li').count(),1);
  assert.doesNotMatch(await p.textContent('#dialog-body'),/Phòng 103/);
  await click('#dialog-close-btn');
  await click('#guest-book');
  const form=p.locator('#guest-form');
  const cards=form.locator('.guest-room-option');
  const checkQuote=async (number,total)=>{
    await form.locator('button:enabled').waitFor();
    const selected=cards.locator('input:checked');
    assert.equal(await selected.count(),1);
    assert.equal(await selected.inputValue(),await form.locator('select').inputValue());
    const picked=cards.filter({hasText:'Phòng '+number,has:p.locator('input:checked')});
    assert(await picked.isVisible());
    assert.equal(await picked.locator('.guest-room-compact-price, .guest-room-option-price strong').textContent(),total);
    assert((await form.locator('.guest-quote-room').innerText()).startsWith('Phòng '+number+' ·'));
    assert.equal(await form.locator('.guest-quote-row--total strong').innerText(),total);
    assert.equal(await form.locator('button').textContent(),'Xác nhận đặt Phòng '+number+' · '+total);
  };
  await p.waitForSelector('#guest-form button:enabled');
  assert.match(await p.textContent('#guest-form select'),/304/);
  await checkQuote('304','850.000 đ');
  await form.locator('[name=departure]').fill('2026-12-28');
  await checkQuote('304','1.700.000 đ');
  await form.locator('[name=guest_count]').fill('3');
  await form.locator('.guest-rooms-empty').waitFor();
  assert.equal(await cards.count(),0);
  assert.equal(await form.locator('select option').count(),0);
  assert(await form.locator('button').isDisabled());
  assert.equal(await form.locator('button').textContent(),'Xác nhận đặt phòng');
  assert(await form.locator('#guest-quote-box').isHidden());
  await form.locator('[data-arrival="2026-12-26"][data-availability=empty]:disabled').waitFor();
  await click('#guest-quick-dates [data-arrival="2026-12-27"]');
  await cards.nth(3).waitFor();
  assert.equal(await cards.count(),4);
  assert.equal(await form.locator('[name=guest_count]').inputValue(),'3');
  assert.equal(await p.inputValue('#guest-form [name=departure]'),'2026-12-29');
  await checkQuote('203','2.900.000 đ');
  await form.locator('[name=guest_count]').fill('1');
  await form.locator('[name=departure]').fill('2026-12-28');
  await p.waitForSelector('#guest-quick-dates [data-arrival="2026-12-28"]:enabled');
  await click('#guest-quick-dates [data-arrival="2026-12-28"]');
  await p.waitForSelector('#guest-room-cards .guest-room-option:nth-child(12)');
  assert.equal(await p.inputValue('#guest-form [name=departure]'),'2026-12-29');
  assert.equal(await p.locator('#guest-room-cards .guest-room-option').count(),12);
  assert.equal(await p.locator('#guest-type-filters .guest-type-chip').count(),5);
  assert(await p.isVisible('#guest-quote-box'));
  await checkLayout('index.html guest form 28-12');
  if (width===1440 || width===390) await p.screenshot({path:'screenshots/qa-guest-28-12-'+vpTag+'.png'});
  await click('#guest-type-filters [data-room-type-filter="Suite Vườn"]');
  assert.equal(await p.locator('#guest-room-cards .guest-room-option:visible').count(),2);
  assert.match(await p.textContent('#guest-quote-box'),/Phòng 301/);
  assert.match(await p.textContent('#guest-quote-box'),/1\.800\.000 đ/);
  assert.match(await p.textContent('#guest-form button'),/301/);
  await p.locator('#guest-quote-box').scrollIntoViewIfNeeded();
  if (width===1440 || width===390) await p.screenshot({path:'screenshots/qa-guest-filter-quote-'+vpTag+'.png'});
  await cards.filter({hasText:'Phòng 302'}).click();
  await checkQuote('302','1.800.000 đ');
  await click('#guest-type-filters [data-room-type-filter="ALL"]');
  assert.equal(await p.locator('#guest-room-cards .guest-room-option:visible').count(),12);
  await checkQuote('302','1.800.000 đ');
  await form.locator('[name=departure]').fill('2026-12-30');
  await checkQuote('302','3.600.000 đ');
  assert.equal(await form.locator('.guest-quote-row--muted span:last-child').innerText(),'327.273 đ');
  await p.waitForSelector('#guest-quick-dates [data-arrival="2026-12-26"]:enabled');
  await click('#guest-quick-dates [data-arrival="2026-12-26"]');
  await p.waitForSelector('#guest-form button:enabled');
  assert.equal(await p.locator('#guest-room-cards .guest-room-option').count(),1);
  await checkQuote('304','1.700.000 đ');
  await click('#guest-form button');
  await p.waitForSelector('#guest-other-bookings [data-open-booking="DP-103"]');
  assert.match(await p.textContent('#guest-room-value'),/304/);
  await p.reload();
  await click('#guest-other-bookings [data-open-booking="DP-103"]');
  assert.match(await p.textContent('#dialog-title'),/DP-103/);
  await p.goto(url+'?id=LT-104');
  assert(!await p.isVisible('dialog'));
  await role('Admin'); p.once('dialog',d=>d.accept()); await click('#panel-reset-btn'); await metric('75%');
  await menu(); await click('.nav-link[href="lich-phong.html"]');
  await p.waitForSelector('[data-room-id]');
  assert.equal(await p.locator('[data-room-id]').count(),12);
  await checkLayout('lich-phong.html');
  await p.selectOption('#floor','2');
  await p.selectOption('#status','overdue');
  await click('#rooms button');
  await click('[data-room-id="R4"]');
  assert.match(await p.textContent('#dialog-body'),/LT-104/);
  await checkLayout('lich-phong.html drawer');
  await click('#close');
  await p.fill('#date','2026-12-29');
  assert.equal(await p.locator('.schedule-room-item--available').count(),12);
  await click('#today');
  for (const ref of ['dat-phong.html?id=DP-103','luu-tru.html?id=LT-104','thanh-toan.html?folio=F4']) {
    await p.goto(new URL(ref,url).href);
    await p.waitForSelector('#record-dialog[open]');
    await checkLayout(ref+' drawer');
    await click('#close');
    await checkLayout(ref);
    assert.equal(await p.locator('[aria-current=page]').count(),1);
  }
  await menu(); await click('.nav-link[href="bao-cao.html"]');
  await p.waitForSelector('#days button');
  assert.equal(await p.locator('#days button').count(),7);
  await click('#month');
  assert.equal(await p.locator('#days button').count(),30);
  await click('#clear');
  await checkLayout('bao-cao.html');
  await click('[data-date="2026-12-24"]');
  await checkLayout('bao-cao.html drawer');
  await click('#dialog-body a');
  await p.waitForSelector('#record-dialog[open]');
  assert.match(p.url(),/thanh-toan.html\?folio=/);
  await checkLayout('thanh-toan.html from report');
  await click('#close');
  await click('#shift');
  await checkLayout('thanh-toan.html shift drawer');
  await p.fill('#opening','200000');
  await click('#shift-form button');
  await p.fill('#actual-CASH','199000');
  await p.fill('#actual-CARD','0');
  await p.fill('#actual-TRANSFER','0');
  assert.match(await p.textContent('#diff-CASH'),/-1\.000/);
  await p.fill('#receiver','Mai');
  await p.fill('#handover','Thiếu 1.000 đồng khi kiểm quỹ');
  p.once('dialog',dialog=>dialog.accept());
  await click('#shift-form button');
  await p.waitForSelector('#opening');
  assert.match(await p.textContent('#dialog-body'),/Có chênh lệch/);
  await click('#close');
  await role('Lễ tân');
  await p.waitForSelector('[data-role-btn="Lễ tân"][aria-pressed=true]',{state:'attached'});
  await p.goto(new URL('bao-cao.html',url).href);
  await p.waitForSelector('#back');
  assert.equal(await p.locator('#days button').count(),0);
  await role('Kế toán');
  await p.waitForSelector('#days button');
  await role('Admin');
  await p.waitForSelector('[data-role-btn="Admin"][aria-pressed=true]',{state:'attached'});
  await menu(); await click('a[href="index.html#phong-gia"]');
  await p.waitForSelector('#record-dialog[open]');
  await click('#dialog-close-btn');
  await metric('75%');
  await menu(); await click('a[href="buong-phong.html"]');
  await checkLayout('buong-phong.html manager');
  const room = p.locator('#rooms article').first();
  async function confirmWork(label) {
    await room.getByRole('button',{name:label,exact:true}).click();
    await p.locator('#hk-confirm-yes').click();
  }
  await confirmWork('Giao dọn');
  await menu(); await click('#demo');
  await checkLayout('buong-phong.html worker');
  await confirmWork('Bắt đầu dọn');
  await confirmWork('Gửi kiểm tra');
  await room.getByText(/Chờ kiểm tra/).waitFor();
  await menu(); await click('#demo');
  await confirmWork('Xác nhận sạch');
  await p.getByText(/Chờ kiểm tra/).waitFor({state:'hidden'});
  assert.deepEqual(errors,[]);
  console.log(width,'PASS');
  await p.close();
}
server.listen(0,'127.0.0.1',async()=>{
  let browser;
  try{
    browser=await chromium.launch({channel:'chrome',headless:true});
    await Promise.all([1440,1024,768,390].map(w=>test(browser,w)));
  }catch(e){console.error(e);process.exitCode=1}
  finally{await browser?.close();server.close()}
});
