-- 四個群組。網址代碼由資料庫自己產生，不在這個檔案裡
insert into grp.cfg(id,store_url) values (1,'https://syunpin1111201-hub.github.io/sign/drink/store/');
insert into grp.groups(id,name,store,phone,mode,zone_label,spot_label,ask,ph,sort) values
('yx','義享天地','熱河','07-3220232','pick','樓層','櫃位','','',1),
('zy','自由黃昏市場','熱河','07-3220232','pick','哪一街','攤位','','',2),
('jg','建國路','熱河','07-3220232','free','','','你的店名和門牌','例如：建國二路 100 號，店名',3),
('fx','鳳西市場','鳳山中山','07-7107300','free','','','你的攤位在哪','例如：賣青菜，米店旁邊',4);
update grp.groups set one_cup=true where id='yx';
update grp.groups set spot_label='店裡' where id='jg';
update grp.groups set spot_label='攤位' where id='fx';
