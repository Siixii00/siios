// 官網翻譯：以繁體原文為鍵，值依序是 簡中、英、日、韓、越、泰
const T = {
'喜依机': ['喜依机','SIIOS','SIIOS','SIIOS','SIIOS','SIIOS'],
'下載 APK': ['下载 APK','Download APK','APK をダウンロード','APK 다운로드','Tải APK','ดาวน์โหลด APK'],
'開始使用': ['开始使用','Get started','はじめる','시작하기','Bắt đầu','เริ่มใช้งาน'],
'功能分頁': ['功能分页','Features','機能タブ','기능 탭','Các tính năng','ฟีเจอร์'],
'語言': ['语言','Language','言語','언어','Ngôn ngữ','ภาษา'],
'首頁': ['首页','Home','ホーム','홈','Trang chủ','หน้าแรก'],
'聊天': ['聊天','Chat','チャット','채팅','Chat','แชต'],
'查手機': ['查手机','Phone check','スマホ確認','폰 엿보기','Xem máy','ดูมือถือ'],
'陪伴': ['陪伴','Together','ふたりの時間','함께하기','Bên nhau','เป็นเพื่อนกัน'],
'生活': ['生活','Daily life','暮らし','생활','Đời sống','ชีวิตประจำวัน'],
'小工具': ['小工具','Tools','ツール','도구','Tiện ích','เครื่องมือ'],
'看他翻手機': ['看他翻手机','See the phone check','スマホ確認を見る','폰 엿보기 보기','Xem cảnh xem máy','ดูตอนเขาเช็กมือถือ'],
'和角色阿澈的聊天畫面': ['和角色阿澈的聊天画面','Chat with a character','キャラクターとのチャット画面','캐릭터와의 채팅 화면','Màn hình chat với nhân vật','หน้าจอแชตกับตัวละคร'],
'聊天列表': ['聊天列表','Chat list','チャット一覧','채팅 목록','Danh sách chat','รายการแชต'],
'記憶': ['记忆','Memory','記憶','기억','Ký ức','ความทรงจำ'],
'聊天、活動、送禮會自動留下記憶，可以查看、搜尋和修改。': ['聊天、活动、送礼会自动留下记忆，可以查看、搜索和修改。','Chats, activities and gifts are remembered automatically. You can view, search and edit them.','会話や活動、贈り物は自動で記憶され、確認・検索・編集できます。','대화, 활동, 선물이 자동으로 기억되고 확인·검색·수정할 수 있어요.','Trò chuyện, hoạt động và quà tặng được tự ghi nhớ; bạn xem, tìm và sửa được.','แชต กิจกรรม และของขวัญจะถูกจดจำอัตโนมัติ เปิดดู ค้นหา และแก้ไขได้'],
'世界書': ['世界书','World Info','ワールドブック','월드북','Sách thế giới','สมุดโลก'],
'寫下世界觀和規則；同一個角色可以開好幾間聊天室，各住在不同世界。': ['写下世界观和规则；同一个角色可以开好几间聊天室，各住在不同世界。','Write the world and its rules. One character can have several chat rooms, each in a different world.','世界観やルールを書けます。同じキャラクターで複数のチャットルームを作り、別々の世界で暮らせます。','세계관과 규칙을 적어요. 한 캐릭터로 여러 채팅방을 열어 각기 다른 세계에서 지낼 수 있어요.','Viết bối cảnh và quy tắc. Một nhân vật có thể mở nhiều phòng chat, mỗi phòng một thế giới.','เขียนโลกและกฎของมัน ตัวละครเดียวเปิดได้หลายห้องแชต แต่ละห้องอยู่คนละโลก'],
'SillyTavern、ChatGPT、Claude 的聊天紀錄和人設可以匯入。': ['SillyTavern、ChatGPT、Claude 的聊天记录和人设可以导入。','Import chat logs and personas from SillyTavern, ChatGPT and Claude.','SillyTavern、ChatGPT、Claude の会話履歴と人物設定を取り込めます。','SillyTavern, ChatGPT, Claude의 대화 기록과 캐릭터 설정을 가져올 수 있어요.','Nhập lịch sử chat và thiết lập nhân vật từ SillyTavern, ChatGPT, Claude.','นำเข้าประวัติแชตและบุคลิกตัวละครจาก SillyTavern, ChatGPT และ Claude ได้'],
'他主動找你': ['他主动找你','They reach out first','向こうから連絡','먼저 말을 걸어요','Chủ động tìm bạn','เขาทักมาก่อน'],
'可以讓角色先傳訊息給你（預設關閉）。': ['可以让角色先发消息给你（默认关闭）。','You can let characters message you first (off by default).','キャラクターから先にメッセージを送れるようにできます（初期設定はオフ）。','캐릭터가 먼저 메시지를 보내게 할 수 있어요(기본값 꺼짐).','Có thể cho nhân vật nhắn trước (mặc định tắt).','ให้ตัวละครส่งข้อความหาคุณก่อนได้ (ปิดไว้ตั้งแต่แรก)'],
'和角色的聊天畫面': ['和角色的聊天画面','Chat with a character','キャラクターとのチャット画面','캐릭터와의 채팅 화면','Màn hình chat với nhân vật','หน้าจอแชตกับตัวละคร'],
'世界書畫面': ['世界书画面','World Info screen','ワールドブック画面','월드북 화면','Màn hình sách thế giới','หน้าจอสมุดโลก'],
'「手機借我看一下。」': ['“手机借我看一下。”','"Let me see your phone."','「スマホ、ちょっと見せて」','“휴대폰 좀 보여 줘.”','"Cho xem điện thoại một chút."','“ขอดูมือถือหน่อยสิ”'],
'把手機交出去，他會翻你的聊天、日記、行事曆、購物和瀏覽紀錄，看到什麼就說什麼。看的時候手機鎖住，你隨時可以拿回來。': ['把手机交出去，他会翻你的聊天、日记、日历、购物和浏览记录，看到什么就说什么。看的时候手机锁住，你随时可以拿回来。','Hand over your phone and they go through your chats, diary, calendar, shopping and browsing history, commenting as they go. The phone stays locked while they look, and you can take it back any time.','スマホを渡すと、チャット、日記、カレンダー、買い物、閲覧履歴を見て、思ったことをそのまま言います。見ている間は操作できず、いつでも取り返せます。','휴대폰을 건네면 채팅, 일기, 달력, 쇼핑, 방문 기록을 보며 본 대로 말해요. 보는 동안 화면은 잠기고 언제든 돌려받을 수 있어요.','Đưa máy cho người ấy: họ xem chat, nhật ký, lịch, mua sắm và lịch sử duyệt web, thấy gì nói nấy. Lúc đó máy bị khóa, bạn lấy lại bất cứ lúc nào.','ยื่นมือถือให้ เขาจะไล่ดูแชต ไดอารี่ ปฏิทิน การซื้อของ และประวัติการท่องเว็บ เห็นอะไรก็พูดออกมา ระหว่างดูเครื่องจะถูกล็อก และคุณขอคืนได้ทุกเมื่อ'],
'「你們很熟啊。我怎麼沒聽你提過這個人。」': ['“你们很熟啊。我怎么没听你提过这个人。”','"You two seem close. How come you never mentioned them?"','「ずいぶん仲がいいんだね。この人の話、聞いたことないけど」','“꽤 친한가 보네. 이 사람 얘기는 왜 한 번도 안 했어?”','"Thân nhỉ. Sao chưa từng nghe bạn nhắc người này?"','“ดูสนิทกันจังนะ ทำไมไม่เคยได้ยินเธอพูดถึงคนนี้เลย”'],
'確認要把手機交給他的視窗': ['确认要把手机交给他的窗口','Confirming the handover','スマホを渡す確認画面','휴대폰을 건넬지 확인하는 창','Cửa sổ xác nhận đưa máy','หน้าต่างยืนยันการยื่นมือถือให้เขา'],
'阿澈正在看聊天列表並留下評語': ['阿澈正在看聊天列表并留下评语','The character reading the chat list','チャット一覧を見ているキャラクター','채팅 목록을 보는 캐릭터','Nhân vật đang xem danh sách chat','ตัวละครกำลังอ่านรายการแชตและแสดงความเห็น'],
'阿澈正在看交換日記': ['阿澈正在看交换日记','The character reading the shared diary','交換日記を見ているキャラクター','교환 일기를 보는 캐릭터','Nhân vật đang xem nhật ký đôi','ตัวละครกำลังอ่านสมุดไดอารี่แลกกันเขียน'],
'宅家': ['宅家','At Home','おうち時間','집콕','Ở nhà','อยู่บ้าน'],
'佈置房間和客廳，邀請角色來家裡，做活動恢復精力。': ['布置房间和客厅，邀请角色来家里，做活动恢复精力。','Decorate your rooms, invite a character over and recharge with activities.','部屋とリビングを飾り、キャラクターを招いて、一緒に過ごして元気を回復します。','방과 거실을 꾸미고 캐릭터를 초대해 활동하며 기운을 회복해요.','Trang trí phòng, mời nhân vật đến chơi, cùng hoạt động để hồi sức.','จัดห้องนอนและห้องนั่งเล่น ชวนตัวละครมาที่บ้าน ทำกิจกรรมเติมพลัง'],
'約會（限 18 歲以上）': ['约会（限 18 岁以上）','Dates (18+)','デート（18歳以上）','데이트 (18세 이상)','Hẹn hò (18+)','ออกเดต (อายุ 18 ปีขึ้นไป)'],
'選個場景和角色出門，約得越多次，越了解彼此。': ['选个场景和角色出门，约得越多次，越了解彼此。','Pick a place and go out together. The more you go, the better you know each other.','場所を選んで一緒に出かけます。重ねるほど、お互いを知っていきます。','장소를 골라 함께 나가요. 만날수록 서로를 더 알게 돼요.','Chọn địa điểm rồi cùng đi; càng hẹn nhiều càng hiểu nhau.','เลือกสถานที่แล้วออกไปกับตัวละคร ยิ่งเดตบ่อยก็ยิ่งรู้ใจกัน'],
'交換日記': ['交换日记','Shared Diary','交換日記','교환 일기','Nhật ký đôi','ไดอารี่แลกกันเขียน'],
'輪流寫日記，有月曆和時間軸兩種看法。': ['轮流写日记，有月历和时间轴两种看法。','Take turns writing, with calendar and timeline views.','交代で日記を書きます。カレンダーとタイムラインの表示があります。','번갈아 일기를 쓰고 달력과 타임라인으로 봐요.','Thay phiên viết, xem theo lịch hoặc dòng thời gian.','ผลัดกันเขียนไดอารี่ ดูได้ทั้งแบบปฏิทินและไทม์ไลน์'],
'宅家的房間佈置畫面': ['宅家的房间布置画面','Room decoration screen','部屋の模様替え画面','방 꾸미기 화면','Màn hình trang trí phòng','หน้าจอจัดห้องตอนอยู่บ้าน'],
'約會的街道場景': ['约会的街道场景','Street scene on a date','デートの街並み','데이트 거리 장면','Cảnh phố khi hẹn hò','ฉากถนนตอนออกเดต'],
'農場': ['农场','Farm','農場','농장','Nông trại','ฟาร์ม'],
'種作物、養動物，天空跟著現實時間變化。': ['种作物、养动物，天空跟着现实时间变化。','Grow crops and raise animals under a sky that follows real time.','作物を育て、動物を飼います。空は現実の時間に合わせて変わります。','작물을 키우고 동물을 돌봐요. 하늘은 실제 시간을 따라 변해요.','Trồng trọt, nuôi thú; bầu trời đổi theo giờ thật.','ปลูกผัก เลี้ยงสัตว์ ใต้ท้องฟ้าที่เปลี่ยนตามเวลาจริง'],
'打工': ['打工','Jobs','アルバイト','아르바이트','Làm thêm','งานพาร์ตไทม์'],
'選一份工開始倒數，時間到了回來領薪水。': ['选一份工开始倒数，时间到了回来领薪水。','Pick a job, let the timer run and come back for your pay.','仕事を選ぶとカウントダウンが始まり、時間が来たら給料を受け取ります。','일을 고르면 카운트다운이 시작되고, 시간이 되면 급여를 받아요.','Chọn việc, đợi đếm ngược xong thì về nhận lương.','เลือกงานแล้วเริ่มนับถอยหลัง ครบเวลาค่อยกลับมารับค่าจ้าง'],
'外送': ['外卖','Delivery','出前','배달','Giao đồ ăn','เดลิเวอรี'],
'在虛擬餐廳點餐，依真實時間顯示備餐和配送。': ['在虚拟餐厅点餐，按真实时间显示备餐和配送。','Order from virtual restaurants; cooking and delivery follow real time.','架空の店に注文すると、調理と配達が実際の時間で進みます。','가상 식당에서 주문하면 실제 시간에 맞춰 조리와 배달이 진행돼요.','Đặt món ở quán ảo; chuẩn bị và giao hàng theo giờ thật.','สั่งอาหารจากร้านสมมติ การเตรียมและจัดส่งเดินตามเวลาจริง'],
'App 裡的錢全部是虛擬的，不能儲值或兌換。': ['App 里的钱全部是虚拟的，不能充值或兑换。','All money in the app is virtual. It cannot be bought or cashed out.','アプリ内のお金はすべて架空で、課金も換金もできません。','앱의 돈은 모두 가상이며 충전하거나 환전할 수 없어요.','Tiền trong ứng dụng đều là ảo, không nạp hay đổi được.','เงินในแอปเป็นเงินสมมติทั้งหมด เติมเงินหรือแลกคืนไม่ได้'],
'像素風農場畫面': ['像素风农场画面','Pixel-art farm','ドット絵の農場画面','픽셀풍 농장 화면','Nông trại kiểu pixel','หน้าจอฟาร์มแบบพิกเซลอาร์ต'],
'打工選工作的畫面': ['打工选工作的画面','Choosing a job','仕事を選ぶ画面','일 고르는 화면','Màn hình chọn việc','หน้าจอเลือกงาน'],
'外送餐廳列表': ['外卖餐厅列表','Restaurant list','出前の店一覧','배달 식당 목록','Danh sách quán','รายชื่อร้านเดลิเวอรี'],
'每天用得到的東西，角色也在旁邊。': ['每天用得到的东西，角色也在旁边。','Everyday tools, with your character beside you.','毎日使うものにも、キャラクターがそばにいます。','매일 쓰는 도구에도 캐릭터가 곁에 있어요.','Đồ dùng hằng ngày, có nhân vật ở bên.','ของใช้ในทุกวัน โดยมีตัวละครอยู่ข้าง ๆ'],
'時間樹': ['时间树','TimeTree','TimeTree','TimeTree','TimeTree','TimeTree'],
'行事曆，行程可以帶時間。': ['日历，行程可以带时间。','A calendar with timed events.','時刻つきの予定を入れられるカレンダー。','시간을 넣을 수 있는 일정 달력.','Lịch có thể ghi giờ cho từng việc.','ปฏิทินที่ใส่เวลาให้นัดหมายได้'],
'每日食譜': ['每日食谱','Daily Recipe','今日のレシピ','오늘의 레시피','Công thức','สูตรอาหารประจำวัน'],
'角色推薦今天煮什麼，另有一百六十多道內建食譜。': ['角色推荐今天煮什么，另有一百六十多道内置食谱。','Your character suggests what to cook, plus over 160 built-in recipes.','今日の献立をキャラクターがおすすめ。内蔵レシピは160以上。','캐릭터가 오늘의 요리를 추천해요. 내장 레시피 160개 이상.','Nhân vật gợi ý món hôm nay, kèm hơn 160 công thức có sẵn.','ตัวละครช่วยแนะนำว่าวันนี้ทำอะไรกินดี มีสูตรในตัวกว่า 160 เมนู'],
'番茄鐘': ['番茄钟','Pomodoro','ポモドーロ','뽀모도로','Pomodoro','โพโมโดโร'],
'專注計時，角色站在畫面裡陪你。': ['专注计时，角色站在画面里陪你。','A focus timer with your character keeping you company.','集中タイマー。画面の中でキャラクターが付き添います。','집중 타이머. 화면 속 캐릭터가 함께해요.','Hẹn giờ tập trung, có nhân vật đứng cạnh.','จับเวลาโฟกัส มีตัวละครอยู่เป็นเพื่อนบนหน้าจอ'],
'還有音樂、天氣、相簿、健康紀錄、谷子圖鑑等。': ['还有音乐、天气、相册、健康记录、谷子图鉴等。','Also music, weather, photos, health log, goods collection and more.','音楽、天気、アルバム、健康記録、グッズ図鑑などもあります。','음악, 날씨, 앨범, 건강 기록, 굿즈 도감 등도 있어요.','Còn có nhạc, thời tiết, ảnh, sổ sức khỏe, sổ sưu tầm…','ยังมีเพลง สภาพอากาศ อัลบั้มรูป บันทึกสุขภาพ สมุดสะสมของ และอื่น ๆ'],
'時間樹行事曆': ['时间树日历','TimeTree calendar','TimeTree のカレンダー','TimeTree 달력','Lịch TimeTree','ปฏิทิน TimeTree'],
'每日食譜畫面': ['每日食谱画面','Daily recipe screen','今日のレシピ画面','오늘의 레시피 화면','Màn hình công thức','หน้าจอสูตรอาหารประจำวัน'],
'番茄鐘與陪伴角色': ['番茄钟与陪伴角色','Pomodoro with a character','ポモドーロとキャラクター','뽀모도로와 캐릭터','Pomodoro cùng nhân vật','โพโมโดโรกับตัวละคร'],
'原始碼公開在 GitHub，裡面怎麼寫的都看得到。': ['源代码公开在 GitHub，里面怎么写的都看得到。','The source code is public on GitHub, so you can see how it works.','ソースコードは GitHub で公開しています。中の作りを自由に確認できます。','소스 코드는 GitHub에 공개되어 있어 어떻게 만들었는지 볼 수 있어요.','Mã nguồn công khai trên GitHub, bạn xem được nó được viết thế nào.','ซอร์สโค้ดเปิดเผยบน GitHub ดูได้ว่าข้างในเขียนอย่างไร'],
'授權': ['授权','License','ライセンス','라이선스','Giấy phép','สัญญาอนุญาต'],
'可以看、可以改、可以分享，要標示出處，禁止營利（CC BY-NC 4.0）。': ['可以看、可以改、可以分享，要注明出处，禁止营利（CC BY-NC 4.0）。','View, adapt and share it with attribution. No commercial use (CC BY-NC 4.0).','クレジットを表示すれば閲覧・改変・共有できます。営利利用は禁止です（CC BY-NC 4.0）。','출처를 밝히면 보고 고치고 나눌 수 있어요. 영리 목적은 금지예요 (CC BY-NC 4.0).','Được xem, sửa và chia sẻ nếu ghi nguồn; cấm dùng để kinh doanh (CC BY-NC 4.0).','ดู แก้ไข และแบ่งปันได้โดยระบุที่มา ห้ามใช้เพื่อการค้า (CC BY-NC 4.0)'],
'安裝檔': ['安装包','Installers','インストールファイル','설치 파일','Tệp cài đặt','ไฟล์ติดตั้ง'],
'APK 和 IPA 由這個倉庫的自動流程打包，發佈在 Releases。': ['APK 和 IPA 由这个仓库的自动流程打包，发布在 Releases。','The APK and IPA are built automatically from this repository and published under Releases.','APK と IPA はこのリポジトリから自動でビルドし、Releases で公開しています。','APK와 IPA는 이 저장소에서 자동으로 빌드해 Releases에 올려요.','APK và IPA được đóng gói tự động từ kho này và đăng ở Releases.','APK และ IPA สร้างโดยระบบอัตโนมัติจากคลังโค้ดนี้ และเผยแพร่ใน Releases'],
'打開 GitHub 倉庫': ['打开 GitHub 仓库','Open on GitHub','GitHub で開く','GitHub에서 열기','Mở trên GitHub','เปิดคลังโค้ดบน GitHub'],
'本軟體免費。付費取得的都不是正當管道，請小心詐騙。本專案不提供、不代理、不代購任何 AI 介面或金鑰。': ['本软件免费。付费获得的都不是正当渠道，请小心诈骗。本项目不提供、不代理、不代购任何 AI 接口或密钥。','This software is free. Any paid copy is not legitimate; beware of scams. The project does not provide, resell or buy AI APIs or keys for anyone.','本ソフトは無料です。有料で入手するものは正規の経路ではありません。詐欺にご注意ください。AI の API やキーの提供・代理・購入代行はしていません。','이 소프트웨어는 무료예요. 돈을 내고 구하는 건 정식 경로가 아니니 사기에 주의하세요. AI API나 키를 제공·대리·구매 대행하지 않아요.','Phần mềm miễn phí. Mọi nơi thu tiền đều không chính thống, hãy cẩn thận lừa đảo. Dự án không cung cấp, đại lý hay mua hộ API hoặc khóa AI.','ซอฟต์แวร์นี้ใช้ฟรี หากมีใครเรียกเก็บเงินแสดงว่าไม่ใช่ช่องทางที่ถูกต้อง ระวังถูกหลอก โครงการนี้ไม่จำหน่าย ไม่เป็นตัวแทน และไม่รับซื้อแทน API หรือคีย์ AI ใด ๆ'],
'這是個人研究 AI 的開源作品，以 CC BY-NC 4.0 授權，禁止營利。限 18 歲以上。': ['这是个人研究 AI 的开源作品，以 CC BY-NC 4.0 授权，禁止营利。限 18 岁以上。','A personal open-source AI research project under CC BY-NC 4.0. No commercial use. Adults 18+ only.','AI を個人で研究するためのオープンソース作品です。CC BY-NC 4.0、営利利用禁止。18歳以上限定。','개인 AI 연구용 오픈 소스 작품이에요. CC BY-NC 4.0, 영리 목적 금지. 18세 이상.','Dự án mã nguồn mở nghiên cứu AI cá nhân, giấy phép CC BY-NC 4.0, cấm kinh doanh. Từ 18 tuổi.','ผลงานโอเพนซอร์สเพื่อการศึกษาค้นคว้าด้าน AI ส่วนบุคคล เผยแพร่ภายใต้ CC BY-NC 4.0 ห้ามใช้เพื่อการค้า สำหรับผู้มีอายุ 18 ปีขึ้นไป'],
'原始碼': ['源代码','Source code','ソースコード','소스 코드','Mã nguồn','ซอร์สโค้ด'],
'隱私權政策': ['隐私政策（繁体中文）','Privacy policy (Chinese)','プライバシーポリシー（中国語）','개인정보 처리방침(중국어)','Chính sách riêng tư (tiếng Trung)','นโยบายความเป็นส่วนตัว (ภาษาจีน)'],
'使用條款': ['使用条款（繁体中文）','Terms of use (Chinese)','利用規約（中国語）','이용약관(중국어)','Điều khoản (tiếng Trung)','ข้อกำหนดการใช้งาน (ภาษาจีน)'],
'關閉': ['关闭','Close','閉じる','닫기','Đóng','ปิด'],
'你想怎麼使用？': ['你想怎么使用？','How would you like to use it?','どうやって使いますか？','어떻게 사용할까요?','Bạn muốn dùng thế nào?','อยากใช้แบบไหน'],
'三種都是同一個喜依机，限 18 歲以上。': ['三种都是同一个喜依机，限 18 岁以上。','All three are the same SIIOS. Adults 18+ only.','どれも同じ SIIOS です。18歳以上限定。','세 가지 모두 같은 SIIOS예요. 18세 이상.','Cả ba đều là cùng một SIIOS. Từ 18 tuổi.','ทั้งสามแบบคือ SIIOS ตัวเดียวกัน สำหรับผู้มีอายุ 18 ปีขึ้นไป'],
'直接用': ['直接用','Use on the web','ブラウザで使う','바로 사용','Dùng trên web','ใช้บนเว็บ'],
'打開網頁版': ['打开网页版','Open web app','Web 版を開く','웹 버전 열기','Mở bản web','เปิดเว็บแอป'],
'用瀏覽器的「加到主畫面」': ['用浏览器的“添加到主屏幕”','Choose "Add to Home Screen" in your browser','ブラウザの「ホーム画面に追加」を使う','브라우저의 “홈 화면에 추가” 사용','Chọn "Thêm vào màn hình chính"','เลือก “เพิ่มไปยังหน้าจอโฮม” ในเบราว์เซอร์'],
'永遠是最新版，電腦和手機都可以': ['永远是最新版，电脑和手机都可以','Always up to date, on computer and phone','常に最新版。パソコンでもスマホでも','항상 최신 버전, PC와 휴대폰 모두','Luôn mới nhất, dùng trên máy tính và điện thoại','เป็นเวอร์ชันล่าสุดเสมอ ใช้ได้ทั้งคอมพิวเตอร์และมือถือ'],
'安卓 APK': ['安卓 APK','Android APK','Android APK','안드로이드 APK','APK Android','Android APK'],
'下載後點開安裝': ['下载后点开安装','Open the downloaded file to install','ダウンロードしたファイルを開いてインストール','내려받은 파일을 열어 설치','Mở tệp vừa tải để cài','ดาวน์โหลดแล้วแตะไฟล์เพื่อติดตั้ง'],
'手機詢問時，允許安裝未知來源': ['手机询问时，允许安装未知来源','When asked, allow installing from unknown sources','確認が出たら「提供元不明のアプリ」を許可','묻는 창이 뜨면 알 수 없는 출처 허용','Khi được hỏi, cho phép cài từ nguồn không xác định','เมื่อเครื่องถาม ให้อนุญาตติดตั้งจากแหล่งที่ไม่รู้จัก'],
'新版直接覆蓋安裝，資料保留': ['新版直接覆盖安装，数据保留','Install new versions over the old one; data is kept','新版は上書きインストールでデータが残ります','새 버전은 덮어 설치하면 데이터 유지','Cài đè bản mới, dữ liệu được giữ','ลงเวอร์ชันใหม่ทับได้เลย ข้อมูลยังอยู่'],
'蘋果 IPA': ['苹果 IPA','iPhone IPA','iPhone 用 IPA','아이폰 IPA','IPA cho iPhone','iPhone IPA'],
'需要一台電腦和 Sideloadly': ['需要一台电脑和 Sideloadly','Needs a computer and Sideloadly','パソコンと Sideloadly が必要','컴퓨터와 Sideloadly가 필요','Cần máy tính và Sideloadly','ต้องใช้คอมพิวเตอร์และ Sideloadly'],
'用自己的 Apple ID 簽章安裝': ['用自己的 Apple ID 签名安装','Sign and install with your own Apple ID','自分の Apple ID で署名してインストール','본인 Apple ID로 서명해 설치','Ký và cài bằng Apple ID của bạn','เซ็นและติดตั้งด้วย Apple ID ของคุณเอง'],
'免費帳號每 7 天要重裝一次': ['免费账号每 7 天要重装一次','Free accounts must reinstall every 7 days','無料アカウントは7日ごとに再インストール','무료 계정은 7일마다 재설치','Tài khoản miễn phí phải cài lại mỗi 7 ngày','บัญชีฟรีต้องติดตั้งใหม่ทุก 7 วัน'],
'下載 IPA': ['下载 IPA','Download IPA','IPA をダウンロード','IPA 다운로드','Tải IPA','ดาวน์โหลด IPA'],
'iPhone 不想用電腦的話，選「直接用」再加到主畫面最簡單。各版本的資料分開存放，換版本前請先在「設定」備份。': ['iPhone 不想用电脑的话，选“直接用”再添加到主屏幕最简单。各版本的数据分开存放，换版本前请先在“设置”备份。','On iPhone without a computer, the web version added to your Home Screen is easiest. Each version stores data separately, so back up in Settings before switching.','iPhone でパソコンを使わないなら、Web 版をホーム画面に追加するのが簡単です。版ごとにデータは別なので、乗り換える前に「設定」でバックアップしてください。','아이폰에서 컴퓨터 없이 쓰려면 웹 버전을 홈 화면에 추가하는 게 가장 쉬워요. 버전마다 데이터가 따로라 바꾸기 전에 “설정”에서 백업하세요.','Dùng iPhone không có máy tính thì bản web thêm vào màn hình chính là dễ nhất. Dữ liệu mỗi bản tách riêng, hãy sao lưu trong Cài đặt trước khi đổi.','บน iPhone ถ้าไม่อยากใช้คอมพิวเตอร์ เลือก “ใช้บนเว็บ” แล้วเพิ่มไปยังหน้าจอโฮมจะง่ายที่สุด แต่ละเวอร์ชันเก็บข้อมูลแยกกัน ก่อนเปลี่ยนให้สำรองข้อมูลใน “การตั้งค่า”'],
'SIIOS 喜依机｜開源的角色陪伴應用': ['SIIOS 喜依机｜开源的角色陪伴应用','SIIOS｜Open-source character companion app','SIIOS｜オープンソースのキャラクター伴走アプリ','SIIOS｜오픈 소스 캐릭터 동반 앱','SIIOS｜Ứng dụng bạn đồng hành mã nguồn mở','SIIOS｜แอปเพื่อนคู่ใจแบบตัวละครที่เป็นโอเพนซอร์ส'],
'開源的': ['开源的','Open-source','オープンソースの','오픈 소스','Ứng dụng đồng hành','โอเพนซอร์ส'],
'角色陪伴應用': ['角色陪伴应用','companion app','キャラ伴走アプリ','캐릭터 동반 앱','mã nguồn mở','แอปเพื่อนคู่ใจแบบตัวละคร'],
'角色你自己寫，AI 金鑰你自己拿，聊天紀錄存在你自己的裝置裡。': ['角色你自己写，AI 密钥你自己拿，聊天记录存在你自己的设备里。','You write the characters, you bring your own AI key, and chat logs are stored on your own device.','キャラクターは自分で書き、AI のキーは自分で用意し、会話の記録は自分の端末に保存します。','캐릭터는 직접 쓰고, AI 키는 직접 준비하고, 대화 기록은 내 기기에 저장돼요.','Bạn tự viết nhân vật, tự lấy khóa AI; lịch sử chat lưu trên máy của bạn.','ตัวละครคุณเขียนเอง คีย์ AI คุณหามาเอง ประวัติแชตเก็บอยู่ในเครื่องของคุณ'],
'喜依机本身不用註冊帳號。AI 費用依各家官方計算。': ['喜依机本身不用注册账号。AI 费用按各家官方计算。','SIIOS itself needs no account. AI fees are set by each provider.','SIIOS 自体はアカウント登録不要です。AI の料金は各提供元の定めによります。','SIIOS 자체는 가입이 필요 없어요. AI 요금은 각 제공사 기준이에요.','Bản thân SIIOS không cần tài khoản. Phí AI tính theo từng nhà cung cấp.','SIIOS ไม่ต้องสมัครบัญชี ค่าใช้ AI คิดตามผู้ให้บริการแต่ละราย'],
'舊紀錄搬得進來，記憶改得動': ['旧记录搬得进来，记忆改得动','Bring old chats in, edit memories','過去の会話を取り込み、記憶は直せる','옛 기록은 가져오고, 기억은 고치고','Mang lịch sử cũ sang, sửa được ký ức','ย้ายแชตเก่าเข้ามาได้ แก้ความทรงจำได้'],
'在通訊軟體回你': ['在聊天软件回你','Replies in your messenger','メッセージアプリでも返信','메신저에서도 답장','Trả lời trong ứng dụng nhắn tin','ตอบคุณในแอปแชต'],
'自己架一個機器人，他也能在 LINE 或微信回你。': ['自己架一个机器人，他也能在 LINE 或微信回你。','Host your own bot and they can reply on LINE or WeChat too.','自分でボットを立てれば、LINE や WeChat でも返信してくれます。','직접 봇을 띄우면 LINE이나 WeChat에서도 답해요.','Tự dựng bot, người ấy trả lời được cả trên LINE hoặc WeChat.','ตั้งบอตของคุณเอง แล้วเขาจะตอบคุณทาง LINE หรือ WeChat ได้'],
'安卓版看得到真的手機': ['安卓版看得到真的手机','On Android, they see your real phone','Android 版は本物のスマホが見える','안드로이드판은 진짜 휴대폰을 봐요','Bản Android xem được máy thật','เวอร์ชัน Android เห็นมือถือจริงของคุณได้'],
'安卓 APK 版還能讓他看你真的手機：使用時間、行事曆、通知、照片。四項都預設關閉，開哪項看哪項。反過來，你也可以看他的手機。': ['安卓 APK 版还能让他看你真的手机：使用时间、日历、通知、照片。四项都默认关闭，开哪项看哪项。反过来，你也可以看他的手机。','The Android APK also lets them look at your real phone: screen time, calendar, notifications and photos. All four are off by default; they only see what you turn on. You can look at their phone too.','Android APK 版では本物のスマホも見せられます：使用時間、カレンダー、通知、写真。4項目とも初期設定はオフで、オンにしたものだけが見えます。逆に相手のスマホも見られます。','안드로이드 APK에서는 진짜 휴대폰도 보여 줄 수 있어요: 사용 시간, 달력, 알림, 사진. 네 가지 모두 기본값은 꺼짐이고 켠 것만 봐요. 반대로 상대의 휴대폰도 볼 수 있어요.','Bản APK Android còn cho người ấy xem máy thật: thời gian dùng, lịch, thông báo, ảnh. Cả bốn mặc định tắt, bật mục nào xem mục đó. Bạn cũng xem được máy của người ấy.','เวอร์ชัน Android APK ยังให้เขาดูมือถือจริงของคุณได้ด้วย ได้แก่ เวลาใช้หน้าจอ ปฏิทิน การแจ้งเตือน และรูปภาพ ทั้งสี่อย่างปิดไว้ตั้งแต่แรก เปิดอันไหนเขาเห็นแค่อันนั้น และคุณก็ดูมือถือของเขาได้เช่นกัน'],
'網頁版只看 App 裡的資料。查看的內容會傳給你設定的 AI 服務。畫面為示意，回覆依模型而異。': ['网页版只看 App 里的数据。查看的内容会传给你设置的 AI 服务。画面为示意，回复因模型而异。','The web version reads only data inside the app. What is viewed is sent to the AI service you set up. Screens are illustrative; replies depend on the model.','Web 版はアプリ内のデータだけを見ます。内容は設定した AI サービスに送られます。画面はイメージで、返答はモデルによって異なります。','웹 버전은 앱 안의 데이터만 봐요. 본 내용은 설정한 AI 서비스로 전송돼요. 화면은 예시이고 답변은 모델에 따라 달라요.','Bản web chỉ đọc dữ liệu trong ứng dụng. Nội dung được gửi tới dịch vụ AI bạn cài đặt. Hình minh họa, câu trả lời tùy mô hình.','เวอร์ชันเว็บดูเฉพาะข้อมูลในแอป สิ่งที่ดูจะถูกส่งไปยังบริการ AI ที่คุณตั้งค่าไว้ ภาพหน้าจอเป็นภาพตัวอย่าง คำตอบต่างกันไปตามโมเดล'],
'B 站和 YouTube，可以一起看': ['B 站和 YouTube，可以一起看','Watch Bilibili and YouTube together','Bilibili も YouTube も一緒に見る','B站과 YouTube, 같이 봐요','Cùng xem Bilibili và YouTube','ดู Bilibili และ YouTube ด้วยกัน'],
'真的影片，邊看邊聊。': ['真的视频，边看边聊。','Real videos, chatting as you watch.','本物の動画を、話しながら。','진짜 영상을 보면서 이야기해요.','Video thật, vừa xem vừa trò chuyện.','วิดีโอจริง ดูไปคุยไป'],
'作息': ['作息','Your schedule','生活リズム','생활 시간','Giờ giấc','ตารางชีวิต'],
'填上你幾點上下班，他知道你什麼時候在忙。': ['填上你几点上下班，他知道你什么时候在忙。','Enter your working hours and they know when you are busy.','出勤・退勤の時間を入れると、忙しい時間を分かってくれます。','출퇴근 시간을 적어 두면 언제 바쁜지 알아요.','Ghi giờ đi làm, tan làm; người ấy biết lúc nào bạn bận.','ใส่เวลาเข้างานเลิกงานของคุณ เขาจะรู้ว่าคุณยุ่งตอนไหน'],
'自己設計周邊，角色會來買': ['自己设计周边，角色会来买','Design merch; your character buys it','自分のグッズを、キャラが買いに来る','내가 만든 굿즈를 캐릭터가 사요','Tự thiết kế đồ lưu niệm, nhân vật đến mua','ออกแบบของสะสมเอง แล้วตัวละครจะมาซื้อ'],
'自己畫圖做成吧唧、立牌、娃娃，開店上架，他會來逛、會下手。': ['自己画图做成吧唧、立牌、娃娃，开店上架，他会来逛、会下手。','Turn your drawings into badges, acrylic stands and plush dolls, put them in your shop, and they drop by and buy.','自分の絵を缶バッジやアクスタ、ぬいにして店に並べると、見に来て買ってくれます。','직접 그린 그림으로 뱃지, 스탠드, 인형을 만들어 가게에 올리면 구경하고 사 가요.','Biến tranh của bạn thành huy hiệu, standee, búp bê, bày vào cửa hàng; người ấy ghé xem và mua.','วาดรูปเองแล้วทำเป็นเข็มกลัด สแตนดี้ หรือตุ๊กตา เปิดร้านวางขาย เขาจะแวะมาเดินดูและซื้อ'],
'番茄鐘、食譜、行事曆、抽籤': ['番茄钟、食谱、日历、抽签','Pomodoro, recipes, calendar, fortune lots','ポモドーロ、レシピ、予定、おみくじ','뽀모도로, 레시피, 달력, 제비뽑기','Pomodoro, công thức, lịch, rút quẻ','โพโมโดโร สูตรอาหาร ปฏิทิน เซียมซี'],
'抽籤': ['抽签','Fortune lots','おみくじ','제비뽑기','Rút quẻ','เซียมซี'],
'自己做籤，可以匯出圖片或 GIF。': ['自己做签，可以导出图片或 GIF。','Make your own lots and export them as images or GIFs.','自分でおみくじを作り、画像や GIF に書き出せます。','직접 제비를 만들고 이미지나 GIF로 내보내요.','Tự làm quẻ, xuất thành ảnh hoặc GIF.','ทำเซียมซีของคุณเอง แล้วส่งออกเป็นรูปหรือ GIF'],
'原始碼公開，禁止營利': ['源代码公开，禁止营利','Open source, non-commercial','ソース公開、営利利用禁止','소스 공개, 영리 금지','Mã nguồn mở, cấm kinh doanh','เปิดซอร์สโค้ด ห้ามใช้เพื่อการค้า'],
'為什麼應用商店找不到？': ['为什么应用商店找不到？','Why is it not in the app stores?','アプリストアにない理由','왜 앱 스토어에 없나요?','Vì sao không có trên kho ứng dụng?','ทำไมถึงไม่มีในแอปสโตร์'],
'上架要付開發者費用：蘋果每年 99 美元，Google Play 一次 25 美元。喜依机免費、禁止營利，目前沒辦法負擔這筆費用，所以沒有上架，改在這裡提供安裝檔。': ['上架要付开发者费用：苹果每年 99 美元，Google Play 一次 25 美元。喜依机免费、禁止营利，目前没办法负担这笔费用，所以没有上架，改在这里提供安装包。','Publishing requires developer fees: US$99 a year for Apple and a one-time US$25 for Google Play. SIIOS is free and non-commercial and cannot cover that for now, so it is not listed; the installers are offered here instead.','ストア公開には開発者登録料がかかります：Apple は年99米ドル、Google Play は一回25米ドルです。SIIOS は無料で営利利用禁止のため、今はこの費用を負担できず、公開していません。代わりにここでインストールファイルを配布しています。','스토어에 올리려면 개발자 비용이 들어요: 애플은 연 99달러, 구글 플레이는 한 번 25달러예요. SIIOS는 무료이고 영리 목적이 아니라 지금은 이 비용을 낼 수 없어 올리지 않았고, 대신 여기에서 설치 파일을 드려요.','Đưa lên kho phải trả phí nhà phát triển: Apple 99 USD mỗi năm, Google Play 25 USD một lần. SIIOS miễn phí, phi thương mại, hiện chưa kham được phí này nên chưa đăng; tệp cài đặt được cung cấp ở đây.','การขึ้นสโตร์มีค่านักพัฒนา Apple ปีละ 99 ดอลลาร์สหรัฐ ส่วน Google Play จ่ายครั้งเดียว 25 ดอลลาร์สหรัฐ SIIOS ใช้ฟรีและไม่หากำไร ตอนนี้ยังจ่ายส่วนนี้ไม่ไหว จึงไม่ได้ขึ้นสโตร์ และแจกไฟล์ติดตั้งที่นี่แทน'],
'下載': ['下载','Download','ダウンロード','다운로드','Tải về','ดาวน์โหลด'],
'免費': ['免费','Free','無料','무료','Miễn phí','ฟรี'],
'開源': ['开源','Open source','オープンソース','오픈 소스','Mã nguồn mở','โอเพนซอร์ส'],
'禁止營利': ['禁止营利','Non-commercial','営利利用禁止','영리 금지','Phi thương mại','ไม่ใช้เพื่อการค้า'],
'左右滑動換頁；點手機換畫面。': ['左右滑动换页；点手机换画面。','Swipe to change pages; tap the phone to change screens.','左右にスワイプでページ切り替え、スマホをタップで画面切り替え。','좌우로 밀어 페이지를 넘기고, 휴대폰을 눌러 화면을 바꿔요.','Vuốt ngang để chuyển trang; chạm điện thoại để đổi màn hình.','ปัดซ้ายขวาเพื่อเปลี่ยนหน้า แตะมือถือเพื่อเปลี่ยนภาพหน้าจอ'],
'選單': ['菜单','Menu','メニュー','메뉴','Menu','เมนู'],
'上一頁': ['上一页','Previous','前へ','이전','Trước','ก่อนหน้า'],
'下一頁': ['下一页','Next','次へ','다음','Tiếp','ถัดไป'],
'開啟聲音進入': ['开启声音进入','Enter with sound','音を出して入る','소리 켜고 들어가기','Vào và bật âm thanh','เข้าชมแบบเปิดเสียง'],
'靜音進入': ['静音进入','Enter muted','音なしで入る','소리 없이 들어가기','Vào không tiếng','เข้าชมแบบปิดเสียง'],
'限 18 歲以上': ['限 18 岁以上','Adults 18+ only','18歳以上限定','18세 이상','Từ 18 tuổi','สำหรับอายุ 18 ปีขึ้นไป'],
'聲音開關': ['声音开关','Toggle sound','音のオン・オフ','소리 켜기/끄기','Bật/tắt âm thanh','เปิด/ปิดเสียง'],
'把手機交給他': ['把手机交给他','Hand them the phone','スマホを渡す','휴대폰 건네기','Đưa máy cho người ấy','ยื่นมือถือให้เขา'],
'讓他繼續看': ['让他继续看','Let them keep looking','続きを見せる','계속 보여 주기','Cho xem tiếp','ให้เขาดูต่อ'],
'再來一次': ['再来一次','Once more','もう一度','다시 하기','Xem lại','อีกครั้ง'],
'「日記寫到一半就不寫了。後來呢？」': ['“日记写到一半就不写了。后来呢？”','"You stopped writing halfway through. What happened next?"','「日記、途中で止まってる。それからどうしたの？」','“일기를 쓰다 말았네. 그다음엔?”','"Nhật ký viết dở rồi bỏ. Sau đó thì sao?"','“ไดอารี่เขียนค้างไว้ครึ่งเดียว แล้วต่อจากนั้นเกิดอะไรขึ้น”'],
'「好了，還你。週末那場電影，我也要去。」': ['“好了，还你。周末那场电影，我也要去。”','"Here, take it back. That movie this weekend, I\'m coming too."','「はい、返す。週末の映画、自分も行くから」','“자, 돌려줄게. 주말 그 영화, 나도 갈래.”','"Rồi, trả đây. Phim cuối tuần đó mình cũng đi."','“เอ้า คืนให้ หนังสุดสัปดาห์นั้น ฉันไปด้วยนะ”'],
'Sideloadly 安裝教學（Windows＋iPhone）': ['Sideloadly 安装教程（Windows＋iPhone）','How to install with Sideloadly (Windows + iPhone)','Sideloadly でのインストール手順（Windows＋iPhone）','Sideloadly 설치 방법 (Windows + iPhone)','Cài bằng Sideloadly (Windows + iPhone)','วิธีติดตั้งด้วย Sideloadly (Windows + iPhone)'],
'電腦安裝 Apple 官網版的 iTunes 和 iCloud。如果裝過 Microsoft Store 版，先移除。iCloud 裝好就行，不用登入，跳出登入視窗直接關掉。': ['电脑安装 Apple 官网版的 iTunes 和 iCloud。如果装过 Microsoft Store 版，先卸载。iCloud 装好就行，不用登录，弹出登录窗口直接关掉。','Install the versions of iTunes and iCloud from Apple’s website. Remove the Microsoft Store versions first if you have them. iCloud only needs to be installed: close its sign-in window without signing in.','Apple 公式サイト版の iTunes と iCloud を入れます。Microsoft Store 版があれば先に削除してください。iCloud は入れるだけで、サインイン画面は閉じて構いません。','Apple 공식 사이트 버전의 iTunes와 iCloud를 설치해요. Microsoft Store 버전이 있으면 먼저 삭제해요. iCloud는 설치만 하면 되고 로그인 창은 그냥 닫아요.','Cài iTunes và iCloud bản tải từ trang Apple. Nếu đã cài bản Microsoft Store thì gỡ trước. iCloud chỉ cần cài, không cần đăng nhập; đóng cửa sổ đăng nhập.','ติดตั้ง iTunes และ iCloud เวอร์ชันจากเว็บไซต์ Apple บนคอมพิวเตอร์ ถ้าเคยลงเวอร์ชัน Microsoft Store ให้ลบออกก่อน iCloud ลงไว้อย่างเดียวพอ ไม่ต้องเข้าสู่ระบบ ถ้ามีหน้าต่างให้เข้าสู่ระบบก็ปิดไปเลย'],
'安裝 Sideloadly，並在本頁下載 IPA。': ['安装 Sideloadly，并在本页下载 IPA。','Install Sideloadly and download the IPA from this page.','Sideloadly をインストールし、このページから IPA をダウンロードします。','Sideloadly를 설치하고 이 페이지에서 IPA를 내려받아요.','Cài Sideloadly và tải IPA ngay trên trang này.','ติดตั้ง Sideloadly แล้วดาวน์โหลด IPA จากหน้านี้'],
'用傳輸線把 iPhone 接上電腦，手機跳出詢問時按「信任」。': ['用数据线把 iPhone 接上电脑，手机弹出询问时点“信任”。','Connect the iPhone with a cable and tap “Trust” when asked.','iPhone をケーブルでパソコンにつなぎ、確認が出たら「信頼」をタップします。','iPhone을 케이블로 연결하고 물어보면 “신뢰”를 눌러요.','Cắm iPhone vào máy tính bằng cáp, khi được hỏi thì chọn “Tin cậy”.','ต่อ iPhone กับคอมพิวเตอร์ด้วยสาย เมื่อมือถือถามให้กด “เชื่อถือ”'],
'打開 Sideloadly，把 IPA 拖進去，輸入你的 Apple ID，按 Start；跳出六位數驗證碼就填進去。': ['打开 Sideloadly，把 IPA 拖进去，输入你的 Apple ID，点 Start；弹出六位数验证码就填进去。','Open Sideloadly, drag the IPA in, enter your Apple ID and press Start. Enter the six-digit code if asked.','Sideloadly を開き、IPA をドラッグして Apple ID を入力し、Start を押します。6桁の確認コードが出たら入力します。','Sideloadly를 열고 IPA를 끌어다 놓은 뒤 Apple ID를 입력하고 Start를 눌러요. 6자리 인증 코드가 뜨면 입력해요.','Mở Sideloadly, kéo tệp IPA vào, nhập Apple ID rồi bấm Start; nếu hỏi mã 6 số thì nhập.','เปิด Sideloadly ลากไฟล์ IPA ใส่ กรอก Apple ID แล้วกด Start ถ้ามีรหัสยืนยันหกหลักให้กรอกลงไป'],
'在手機打開「設定 → 一般 → VPN 與裝置管理」，點你的 Apple ID，按「信任」。': ['在手机打开“设置 → 通用 → VPN 与设备管理”，点你的 Apple ID，点“信任”。','On the phone, open Settings → General → VPN & Device Management, tap your Apple ID, then Trust.','iPhone の「設定 → 一般 → VPNとデバイス管理」で自分の Apple ID を選び「信頼」を押します。','휴대폰에서 “설정 → 일반 → VPN 및 기기 관리”를 열고 Apple ID를 눌러 “신뢰”해요.','Trên điện thoại vào Cài đặt → Cài đặt chung → Quản lý VPN & Thiết bị, chọn Apple ID rồi bấm Tin cậy.','ในมือถือ เปิด “การตั้งค่า → ทั่วไป → VPN และการจัดการอุปกรณ์” แตะ Apple ID ของคุณ แล้วกด “เชื่อถือ”'],
'iOS 16 以上：打開「設定 → 隱私權與安全性 → 開發者模式」，重新開機後按「開啟」。找不到這一項，通常是 App 還沒裝進手機。': ['iOS 16 以上：打开“设置 → 隐私与安全性 → 开发者模式”，重启后点“打开”。找不到这一项，通常是 App 还没装进手机。','iOS 16 and later: turn on Settings → Privacy & Security → Developer Mode, restart, then confirm. If the option is missing, the app usually isn’t installed yet.','iOS 16 以降：「設定 → プライバシーとセキュリティ → デベロッパモード」をオンにして再起動し、「オンにする」を押します。項目がない場合は、アプリがまだ入っていないことが多いです。','iOS 16 이상: “설정 → 개인정보 보호 및 보안 → 개발자 모드”를 켜고 재시동한 뒤 “켜기”를 눌러요. 항목이 없으면 보통 앱이 아직 설치되지 않은 거예요.','iOS 16 trở lên: bật Cài đặt → Quyền riêng tư & Bảo mật → Chế độ nhà phát triển, khởi động lại rồi xác nhận. Nếu không thấy mục này thì thường là ứng dụng chưa được cài.','iOS 16 ขึ้นไป เปิด “การตั้งค่า → ความเป็นส่วนตัวและความปลอดภัย → โหมดนักพัฒนา” รีสตาร์ตเครื่องแล้วกด “เปิด” ถ้าไม่เจอหัวข้อนี้ มักเป็นเพราะแอปยังไม่ได้ติดตั้งลงเครื่อง'],
'Sideloadly 是第三方工具，Apple ID 的帳號密碼是打在它裡面，喜依机拿不到。不放心的話，可以另外開一個 Apple ID。': ['Sideloadly 是第三方工具，Apple ID 的账号密码是输在它里面的，喜依机拿不到。不放心的话，可以另开一个 Apple ID。','Sideloadly is a third-party tool. Your Apple ID and password are typed into it; SIIOS never receives them. If unsure, use a separate Apple ID.','Sideloadly は他社製のツールです。Apple ID とパスワードはそのツールに入力するもので、SIIOS には渡りません。心配な場合は別の Apple ID を作ってください。','Sideloadly는 제3자 도구예요. Apple ID와 비밀번호는 그 도구에 입력하는 것이고 SIIOS는 받지 않아요. 걱정되면 Apple ID를 따로 만드세요.','Sideloadly là công cụ bên thứ ba. Apple ID và mật khẩu được nhập vào công cụ đó; SIIOS không nhận được. Nếu chưa yên tâm, hãy dùng Apple ID riêng.','Sideloadly เป็นเครื่องมือของบุคคลที่สาม Apple ID และรหัสผ่านจะกรอกในโปรแกรมนั้น SIIOS ไม่ได้รับข้อมูลเหล่านี้ ถ้าไม่สบายใจ ให้สร้าง Apple ID แยกอีกอัน'],
'免費 Apple ID 簽的 App 7 天到期。用同一個 Apple ID 重簽、直接覆蓋安裝，資料會保留。這種方式同時最多裝 3 個 App。': ['免费 Apple ID 签的 App 7 天到期。用同一个 Apple ID 重签、直接覆盖安装，数据会保留。这种方式同时最多装 3 个 App。','Apps signed with a free Apple ID expire after 7 days. Re-sign with the same Apple ID and install over it to keep your data. At most 3 apps can be installed this way.','無料の Apple ID で署名したアプリは7日で期限切れになります。同じ Apple ID で署名し直して上書きすればデータは残ります。この方法で同時に入れられるのは3個までです。','무료 Apple ID로 서명한 앱은 7일 뒤 만료돼요. 같은 Apple ID로 다시 서명해 덮어 설치하면 데이터가 남아요. 이 방식은 동시에 앱 3개까지예요.','Ứng dụng ký bằng Apple ID miễn phí hết hạn sau 7 ngày. Ký lại bằng cùng Apple ID và cài đè thì dữ liệu được giữ. Cách này cài tối đa 3 ứng dụng cùng lúc.','แอปที่เซ็นด้วย Apple ID ฟรีจะหมดอายุใน 7 วัน ให้เซ็นใหม่ด้วย Apple ID เดิมแล้วติดตั้งทับ ข้อมูลจะยังอยู่ วิธีนี้ติดตั้งได้พร้อมกันสูงสุด 3 แอป'],
'抓不到手機時：重開電腦，換一條線或換一個 USB 孔。': ['电脑认不到手机时：重启电脑，换一条线或换一个 USB 口。','If the computer doesn’t see the phone: restart it, or try another cable or USB port.','iPhone が認識されないときは、パソコンを再起動するか、別のケーブルや USB ポートを試してください。','휴대폰이 인식되지 않으면 컴퓨터를 재시동하거나 다른 케이블·USB 포트를 써 보세요.','Nếu máy tính không nhận điện thoại: khởi động lại máy, đổi cáp hoặc cổng USB.','ถ้าคอมพิวเตอร์หามือถือไม่เจอ ให้รีสตาร์ตคอมพิวเตอร์ หรือเปลี่ยนสายหรือช่อง USB'],
'Sideloadly 官網': ['Sideloadly 官网','Sideloadly website','Sideloadly 公式サイト','Sideloadly 공식 사이트','Trang Sideloadly','เว็บไซต์ Sideloadly'],
'iTunes（Apple 下載）': ['iTunes（Apple 下载）','iTunes (from Apple)','iTunes（Apple 配布）','iTunes (Apple 다운로드)','iTunes (từ Apple)','iTunes (ดาวน์โหลดจาก Apple)'],
'iCloud（Apple 下載）': ['iCloud（Apple 下载）','iCloud (from Apple)','iCloud（Apple 配布）','iCloud (Apple 다운로드)','iCloud (từ Apple)','iCloud (ดาวน์โหลดจาก Apple)'],
};
const LANGS = ['zh-Hant', 'zh-Hans', 'en', 'ja', 'ko', 'vi', 'th'];
const pick = (() => {
  const saved = new URLSearchParams(location.search).get('lang') || localStorage.getItem('site_lang');
  if (LANGS.includes(saved)) return saved;
  const n = (navigator.language || '').toLowerCase();
  if (n.startsWith('zh')) return /hans|cn|sg/.test(n) ? 'zh-Hans' : 'zh-Hant';
  return LANGS.find(l => n.startsWith(l)) || (n ? 'en' : 'zh-Hant');
})();
const originals = [];
const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
for (let node; (node = walker.nextNode());) {
  const key = node.nodeValue.trim();
  if (T[key]) originals.push([node, 'nodeValue', key, node.nodeValue]);
}
for (const el of document.querySelectorAll('[alt],[aria-label]')) {
  for (const attr of ['alt', 'aria-label']) {
    const key = el.getAttribute(attr);
    if (T[key]) originals.push([el, attr, key, key]);
  }
}
function setLang(lang) {
  const i = LANGS.indexOf(lang) - 1;
  for (const [target, prop, key, raw] of originals) {
    const text = i < 0 ? raw : raw.replace(key, () => T[key][i]);
    if (prop === 'nodeValue') target.nodeValue = text; else target.setAttribute(prop, text);
  }
  document.documentElement.lang = lang;
}
const select = document.getElementById('lang');
select.value = pick;
select.onchange = () => { localStorage.setItem('site_lang', select.value); setLang(select.value); };
setLang(pick);
