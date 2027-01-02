// 官網翻譯：以繁體原文為鍵，值依序是 簡中、英、日、韓、越
const T = {
'SIIOS 喜依机｜他住在這支手機裡': ['SIIOS 喜依机｜他住在这支手机里','SIIOS｜They live inside this phone','SIIOS｜このスマホに住んでいる','SIIOS｜이 휴대폰 속에 살아요','SIIOS｜Người ấy sống trong chiếc máy này'],
'喜依机': ['喜依机','SIIOS','SIIOS','SIIOS','SIIOS'],
'SIIOS・限 18 歲以上': ['SIIOS・限 18 岁以上','Adults 18+ only','18歳以上限定','18세 이상','Chỉ dành cho người từ 18 tuổi'],
'下載 APK': ['下载 APK','Download APK','APK をダウンロード','APK 다운로드','Tải APK'],
'開始使用': ['开始使用','Get started','はじめる','시작하기','Bắt đầu'],
'功能分頁': ['功能分页','Features','機能タブ','기능 탭','Các tính năng'],
'語言': ['语言','Language','言語','언어','Ngôn ngữ'],
'首頁': ['首页','Home','ホーム','홈','Trang chủ'],
'聊天': ['聊天','Chat','チャット','채팅','Chat'],
'查手機': ['查手机','Phone check','スマホ確認','폰 엿보기','Xem máy'],
'陪伴': ['陪伴','Together','ふたりの時間','함께하기','Bên nhau'],
'生活': ['生活','Daily life','暮らし','생활','Đời sống'],
'小工具': ['小工具','Tools','ツール','도구','Tiện ích'],
'他住在': ['他住在','They live','このスマホに','이 휴대폰 속에','Người ấy sống'],
'這支手機裡': ['这支手机里','inside this phone','住んでいる','살아요','trong chiếc máy này'],
'SIIOS 喜依机是一個跑在瀏覽器裡的角色陪伴 PWA。角色和你聊天、翻你的手機、陪你過日子。': ['SIIOS 喜依机是一个跑在浏览器里的角色陪伴 PWA。角色和你聊天、翻你的手机、陪你过日子。','SIIOS is a character companion PWA that runs in your browser. Your character chats with you, goes through your phone and shares your days.','SIIOS はブラウザで動くキャラクター伴走型の PWA です。キャラクターがあなたと話し、スマホをのぞき、毎日を一緒に過ごします。','SIIOS는 브라우저에서 돌아가는 캐릭터 동반 PWA예요. 캐릭터가 당신과 대화하고, 휴대폰을 들여다보고, 하루를 함께 보내요.','SIIOS là PWA bạn đồng hành nhân vật chạy trên trình duyệt. Nhân vật trò chuyện, xem điện thoại của bạn và cùng bạn sống mỗi ngày.'],
'角色由你自己建立。需要自備 AI 介面的金鑰，費用依各家官方計算。': ['角色由你自己建立。需要自备 AI 接口的密钥，费用按各家官方计算。','You create the characters yourself. You need your own AI API key; fees are set by each provider.','キャラクターは自分で作ります。AI の API キーは各自で用意してください。料金は各提供元の定めによります。','캐릭터는 직접 만들어요. AI API 키는 직접 준비해야 하며 요금은 각 제공사 기준이에요.','Bạn tự tạo nhân vật. Cần có khóa API AI của riêng bạn; phí tính theo từng nhà cung cấp.'],
'看他翻手機': ['看他翻手机','See the phone check','スマホ確認を見る','폰 엿보기 보기','Xem cảnh xem máy'],
'和角色阿澈的聊天畫面': ['和角色阿澈的聊天画面','Chat with a character','キャラクターとのチャット画面','캐릭터와의 채팅 화면','Màn hình chat với nhân vật'],
'聊天列表': ['聊天列表','Chat list','チャット一覧','채팅 목록','Danh sách chat'],
'每個角色有自己的對話，也記得你說過的事。': ['每个角色有自己的对话，也记得你说过的事。','Every character has their own conversation and remembers what you said.','キャラクターごとに会話があり、あなたの話を覚えています。','캐릭터마다 대화가 따로 있고, 당신이 한 말을 기억해요.','Mỗi nhân vật có cuộc trò chuyện riêng và nhớ điều bạn nói.'],
'記憶': ['记忆','Memory','記憶','기억','Ký ức'],
'聊天、活動、送禮會自動留下記憶，可以查看、搜尋和修改。': ['聊天、活动、送礼会自动留下记忆，可以查看、搜索和修改。','Chats, activities and gifts are remembered automatically. You can view, search and edit them.','会話や活動、贈り物は自動で記憶され、確認・検索・編集できます。','대화, 활동, 선물이 자동으로 기억되고 확인·검색·수정할 수 있어요.','Trò chuyện, hoạt động và quà tặng được tự ghi nhớ; bạn xem, tìm và sửa được.'],
'世界書': ['世界书','World Info','ワールドブック','월드북','Sách thế giới'],
'寫下世界觀和規則；同一個角色可以開好幾間聊天室，各住在不同世界。': ['写下世界观和规则；同一个角色可以开好几间聊天室，各住在不同世界。','Write the world and its rules. One character can have several chat rooms, each in a different world.','世界観やルールを書けます。同じキャラクターで複数のチャットルームを作り、別々の世界で暮らせます。','세계관과 규칙을 적어요. 한 캐릭터로 여러 채팅방을 열어 각기 다른 세계에서 지낼 수 있어요.','Viết bối cảnh và quy tắc. Một nhân vật có thể mở nhiều phòng chat, mỗi phòng một thế giới.'],
'搬家': ['搬家','Moving in','引っ越し','옮겨오기','Chuyển nhà'],
'SillyTavern、ChatGPT、Claude 的聊天紀錄和人設可以匯入。': ['SillyTavern、ChatGPT、Claude 的聊天记录和人设可以导入。','Import chat logs and personas from SillyTavern, ChatGPT and Claude.','SillyTavern、ChatGPT、Claude の会話履歴と人物設定を取り込めます。','SillyTavern, ChatGPT, Claude의 대화 기록과 캐릭터 설정을 가져올 수 있어요.','Nhập lịch sử chat và thiết lập nhân vật từ SillyTavern, ChatGPT, Claude.'],
'他主動找你': ['他主动找你','They reach out first','向こうから連絡','먼저 말을 걸어요','Chủ động tìm bạn'],
'可以讓角色先傳訊息給你（預設關閉）。': ['可以让角色先发消息给你（默认关闭）。','You can let characters message you first (off by default).','キャラクターから先にメッセージを送れるようにできます（初期設定はオフ）。','캐릭터가 먼저 메시지를 보내게 할 수 있어요(기본값 꺼짐).','Có thể cho nhân vật nhắn trước (mặc định tắt).'],
'記憶管理畫面': ['记忆管理画面','Memory manager','記憶の管理画面','기억 관리 화면','Màn hình quản lý ký ức'],
'和角色的聊天畫面': ['和角色的聊天画面','Chat with a character','キャラクターとのチャット画面','캐릭터와의 채팅 화면','Màn hình chat với nhân vật'],
'世界書畫面': ['世界书画面','World Info screen','ワールドブック画面','월드북 화면','Màn hình sách thế giới'],
'「手機借我看一下。」': ['“手机借我看一下。”','"Let me see your phone."','「スマホ、ちょっと見せて」','“휴대폰 좀 보여 줘.”','"Cho xem điện thoại một chút."'],
'把手機交出去，他會翻你的聊天、日記、行事曆、購物和瀏覽紀錄，看到什麼就說什麼。看的時候手機鎖住，你隨時可以拿回來。': ['把手机交出去，他会翻你的聊天、日记、日历、购物和浏览记录，看到什么就说什么。看的时候手机锁住，你随时可以拿回来。','Hand over your phone and they go through your chats, diary, calendar, shopping and browsing history, commenting as they go. The phone stays locked while they look, and you can take it back any time.','スマホを渡すと、チャット、日記、カレンダー、買い物、閲覧履歴を見て、思ったことをそのまま言います。見ている間は操作できず、いつでも取り返せます。','휴대폰을 건네면 채팅, 일기, 달력, 쇼핑, 방문 기록을 보며 본 대로 말해요. 보는 동안 화면은 잠기고 언제든 돌려받을 수 있어요.','Đưa máy cho người ấy: họ xem chat, nhật ký, lịch, mua sắm và lịch sử duyệt web, thấy gì nói nấy. Lúc đó máy bị khóa, bạn lấy lại bất cứ lúc nào.'],
'他看到同事傳「那我去接你」：': ['他看到同事发“那我去接你”：','Seeing a coworker write "I\'ll pick you up":','同僚の「じゃあ迎えに行くね」を見て：','동료가 보낸 "그럼 데리러 갈게"를 보고:','Thấy đồng nghiệp nhắn "Vậy mình đến đón bạn":'],
'「你們很熟啊。我怎麼沒聽你提過這個人。」': ['“你们很熟啊。我怎么没听你提过这个人。”','"You two seem close. How come you never mentioned them?"','「ずいぶん仲がいいんだね。この人の話、聞いたことないけど」','“꽤 친한가 보네. 이 사람 얘기는 왜 한 번도 안 했어?”','"Thân nhỉ. Sao chưa từng nghe bạn nhắc người này?"'],
'反過來，你也可以看他的手機。': ['反过来，你也可以看他的手机。','You can look at their phone too.','逆に、相手のスマホを見ることもできます。','반대로 당신도 상대의 휴대폰을 볼 수 있어요.','Ngược lại, bạn cũng xem được máy của người ấy.'],
'只看 App 裡的資料。查看的內容會傳給你設定的 AI 服務。畫面為示意，回覆依模型而異。': ['只看 App 里的数据。查看的内容会传给你设置的 AI 服务。画面为示意，回复因模型而异。','Only data inside the app is read, and what is viewed is sent to the AI service you set up. Screens are illustrative; replies depend on the model.','見るのはアプリ内のデータだけで、内容は設定した AI サービスに送られます。画面はイメージで、返答はモデルによって異なります。','앱 안의 데이터만 보며, 본 내용은 설정한 AI 서비스로 전송돼요. 화면은 예시이고 답변은 모델에 따라 달라요.','Chỉ đọc dữ liệu trong ứng dụng; nội dung được gửi tới dịch vụ AI bạn cài đặt. Hình minh họa, câu trả lời tùy mô hình.'],
'確認要把手機交給他的視窗': ['确认要把手机交给他的窗口','Confirming the handover','スマホを渡す確認画面','휴대폰을 건넬지 확인하는 창','Cửa sổ xác nhận đưa máy'],
'阿澈正在看聊天列表並留下評語': ['阿澈正在看聊天列表并留下评语','The character reading the chat list','チャット一覧を見ているキャラクター','채팅 목록을 보는 캐릭터','Nhân vật đang xem danh sách chat'],
'阿澈正在看交換日記': ['阿澈正在看交换日记','The character reading the shared diary','交換日記を見ているキャラクター','교환 일기를 보는 캐릭터','Nhân vật đang xem nhật ký đôi'],
'不只在聊天室裡見面。': ['不只在聊天室里见面。','More than meeting in a chat room.','会えるのはチャットの中だけじゃありません。','채팅방에서만 만나는 게 아니에요.','Không chỉ gặp nhau trong phòng chat.'],
'宅家': ['宅家','At Home','おうち時間','집콕','Ở nhà'],
'佈置房間和客廳，邀請角色來家裡，做活動恢復精力。': ['布置房间和客厅，邀请角色来家里，做活动恢复精力。','Decorate your rooms, invite a character over and recharge with activities.','部屋とリビングを飾り、キャラクターを招いて、一緒に過ごして元気を回復します。','방과 거실을 꾸미고 캐릭터를 초대해 활동하며 기운을 회복해요.','Trang trí phòng, mời nhân vật đến chơi, cùng hoạt động để hồi sức.'],
'約會（限 18 歲以上）': ['约会（限 18 岁以上）','Dates (18+)','デート（18歳以上）','데이트 (18세 이상)','Hẹn hò (18+)'],
'選個場景和角色出門，約得越多次，越了解彼此。': ['选个场景和角色出门，约得越多次，越了解彼此。','Pick a place and go out together. The more you go, the better you know each other.','場所を選んで一緒に出かけます。重ねるほど、お互いを知っていきます。','장소를 골라 함께 나가요. 만날수록 서로를 더 알게 돼요.','Chọn địa điểm rồi cùng đi; càng hẹn nhiều càng hiểu nhau.'],
'交換日記': ['交换日记','Shared Diary','交換日記','교환 일기','Nhật ký đôi'],
'輪流寫日記，有月曆和時間軸兩種看法。': ['轮流写日记，有月历和时间轴两种看法。','Take turns writing, with calendar and timeline views.','交代で日記を書きます。カレンダーとタイムラインの表示があります。','번갈아 일기를 쓰고 달력과 타임라인으로 봐요.','Thay phiên viết, xem theo lịch hoặc dòng thời gian.'],
'宅家的房間佈置畫面': ['宅家的房间布置画面','Room decoration screen','部屋の模様替え画面','방 꾸미기 화면','Màn hình trang trí phòng'],
'約會的街道場景': ['约会的街道场景','Street scene on a date','デートの街並み','데이트 거리 장면','Cảnh phố khi hẹn hò'],
'賺一點虛擬的錢，過一點小日子。': ['赚一点虚拟的钱，过一点小日子。','Earn some play money and enjoy the little things.','ゲーム内のお金を稼いで、小さな暮らしを。','가상의 돈을 벌며 소소하게 살아요.','Kiếm chút tiền ảo, sống những ngày nho nhỏ.'],
'農場': ['农场','Farm','農場','농장','Nông trại'],
'種作物、養動物，天空跟著現實時間變化。': ['种作物、养动物，天空跟着现实时间变化。','Grow crops and raise animals under a sky that follows real time.','作物を育て、動物を飼います。空は現実の時間に合わせて変わります。','작물을 키우고 동물을 돌봐요. 하늘은 실제 시간을 따라 변해요.','Trồng trọt, nuôi thú; bầu trời đổi theo giờ thật.'],
'打工': ['打工','Jobs','アルバイト','아르바이트','Làm thêm'],
'選一份工開始倒數，時間到了回來領薪水。': ['选一份工开始倒数，时间到了回来领薪水。','Pick a job, let the timer run and come back for your pay.','仕事を選ぶとカウントダウンが始まり、時間が来たら給料を受け取ります。','일을 고르면 카운트다운이 시작되고, 시간이 되면 급여를 받아요.','Chọn việc, đợi đếm ngược xong thì về nhận lương.'],
'外送': ['外卖','Delivery','出前','배달','Giao đồ ăn'],
'在虛擬餐廳點餐，依真實時間顯示備餐和配送。': ['在虚拟餐厅点餐，按真实时间显示备餐和配送。','Order from virtual restaurants; cooking and delivery follow real time.','架空の店に注文すると、調理と配達が実際の時間で進みます。','가상 식당에서 주문하면 실제 시간에 맞춰 조리와 배달이 진행돼요.','Đặt món ở quán ảo; chuẩn bị và giao hàng theo giờ thật.'],
'App 裡的錢全部是虛擬的，不能儲值或兌換。': ['App 里的钱全部是虚拟的，不能充值或兑换。','All money in the app is virtual. It cannot be bought or cashed out.','アプリ内のお金はすべて架空で、課金も換金もできません。','앱의 돈은 모두 가상이며 충전하거나 환전할 수 없어요.','Tiền trong ứng dụng đều là ảo, không nạp hay đổi được.'],
'像素風農場畫面': ['像素风农场画面','Pixel-art farm','ドット絵の農場画面','픽셀풍 농장 화면','Nông trại kiểu pixel'],
'打工選工作的畫面': ['打工选工作的画面','Choosing a job','仕事を選ぶ画面','일 고르는 화면','Màn hình chọn việc'],
'外送餐廳列表': ['外卖餐厅列表','Restaurant list','出前の店一覧','배달 식당 목록','Danh sách quán'],
'每天用得到的東西，角色也在旁邊。': ['每天用得到的东西，角色也在旁边。','Everyday tools, with your character beside you.','毎日使うものにも、キャラクターがそばにいます。','매일 쓰는 도구에도 캐릭터가 곁에 있어요.','Đồ dùng hằng ngày, có nhân vật ở bên.'],
'時間樹': ['时间树','TimeTree','TimeTree','TimeTree','TimeTree'],
'行事曆，行程可以帶時間。': ['日历，行程可以带时间。','A calendar with timed events.','時刻つきの予定を入れられるカレンダー。','시간을 넣을 수 있는 일정 달력.','Lịch có thể ghi giờ cho từng việc.'],
'每日食譜': ['每日食谱','Daily Recipe','今日のレシピ','오늘의 레시피','Công thức'],
'角色推薦今天煮什麼，另有一百六十多道內建食譜。': ['角色推荐今天煮什么，另有一百六十多道内置食谱。','Your character suggests what to cook, plus over 160 built-in recipes.','今日の献立をキャラクターがおすすめ。内蔵レシピは160以上。','캐릭터가 오늘의 요리를 추천해요. 내장 레시피 160개 이상.','Nhân vật gợi ý món hôm nay, kèm hơn 160 công thức có sẵn.'],
'番茄鐘': ['番茄钟','Pomodoro','ポモドーロ','뽀모도로','Pomodoro'],
'專注計時，角色站在畫面裡陪你。': ['专注计时，角色站在画面里陪你。','A focus timer with your character keeping you company.','集中タイマー。画面の中でキャラクターが付き添います。','집중 타이머. 화면 속 캐릭터가 함께해요.','Hẹn giờ tập trung, có nhân vật đứng cạnh.'],
'還有音樂、天氣、相簿、健康紀錄、谷子圖鑑等。': ['还有音乐、天气、相册、健康记录、谷子图鉴等。','Also music, weather, photos, health log, goods collection and more.','音楽、天気、アルバム、健康記録、グッズ図鑑などもあります。','음악, 날씨, 앨범, 건강 기록, 굿즈 도감 등도 있어요.','Còn có nhạc, thời tiết, ảnh, sổ sức khỏe, sổ sưu tầm…'],
'時間樹行事曆': ['时间树日历','TimeTree calendar','TimeTree のカレンダー','TimeTree 달력','Lịch TimeTree'],
'每日食譜畫面': ['每日食谱画面','Daily recipe screen','今日のレシピ画面','오늘의 레시피 화면','Màn hình công thức'],
'番茄鐘與陪伴角色': ['番茄钟与陪伴角色','Pomodoro with a character','ポモドーロとキャラクター','뽀모도로와 캐릭터','Pomodoro cùng nhân vật'],
'本軟體免費。付費取得的都不是正當管道，請小心詐騙。本專案不提供、不代理、不代購任何 AI 介面或金鑰。': ['本软件免费。付费获得的都不是正当渠道，请小心诈骗。本项目不提供、不代理、不代购任何 AI 接口或密钥。','This software is free. Any paid copy is not legitimate; beware of scams. The project does not provide, resell or buy AI APIs or keys for anyone.','本ソフトは無料です。有料で入手するものは正規の経路ではありません。詐欺にご注意ください。AI の API やキーの提供・代理・購入代行はしていません。','이 소프트웨어는 무료예요. 돈을 내고 구하는 건 정식 경로가 아니니 사기에 주의하세요. AI API나 키를 제공·대리·구매 대행하지 않아요.','Phần mềm miễn phí. Mọi nơi thu tiền đều không chính thống, hãy cẩn thận lừa đảo. Dự án không cung cấp, đại lý hay mua hộ API hoặc khóa AI.'],
'這是個人研究 AI 的開源作品，以 CC BY-NC 4.0 授權，禁止營利。限 18 歲以上。': ['这是个人研究 AI 的开源作品，以 CC BY-NC 4.0 授权，禁止营利。限 18 岁以上。','A personal open-source AI research project under CC BY-NC 4.0. No commercial use. Adults 18+ only.','AI を個人で研究するためのオープンソース作品です。CC BY-NC 4.0、営利利用禁止。18歳以上限定。','개인 AI 연구용 오픈 소스 작품이에요. CC BY-NC 4.0, 영리 목적 금지. 18세 이상.','Dự án mã nguồn mở nghiên cứu AI cá nhân, giấy phép CC BY-NC 4.0, cấm kinh doanh. Từ 18 tuổi.'],
'原始碼': ['源代码','Source code','ソースコード','소스 코드','Mã nguồn'],
'隱私權政策': ['隐私政策（繁体中文）','Privacy policy (Chinese)','プライバシーポリシー（中国語）','개인정보 처리방침(중국어)','Chính sách riêng tư (tiếng Trung)'],
'使用條款': ['使用条款（繁体中文）','Terms of use (Chinese)','利用規約（中国語）','이용약관(중국어)','Điều khoản (tiếng Trung)'],
'關閉': ['关闭','Close','閉じる','닫기','Đóng'],
'你想怎麼使用？': ['你想怎么使用？','How would you like to use it?','どうやって使いますか？','어떻게 사용할까요?','Bạn muốn dùng thế nào?'],
'三種都是同一個喜依机，限 18 歲以上。': ['三种都是同一个喜依机，限 18 岁以上。','All three are the same SIIOS. Adults 18+ only.','どれも同じ SIIOS です。18歳以上限定。','세 가지 모두 같은 SIIOS예요. 18세 이상.','Cả ba đều là cùng một SIIOS. Từ 18 tuổi.'],
'直接用': ['直接用','Use on the web','ブラウザで使う','바로 사용','Dùng trên web'],
'打開網頁版': ['打开网页版','Open web app','Web 版を開く','웹 버전 열기','Mở bản web'],
'用瀏覽器的「加到主畫面」': ['用浏览器的“添加到主屏幕”','Choose "Add to Home Screen" in your browser','ブラウザの「ホーム画面に追加」を使う','브라우저의 “홈 화면에 추가” 사용','Chọn "Thêm vào màn hình chính"'],
'永遠是最新版，電腦和手機都可以': ['永远是最新版，电脑和手机都可以','Always up to date, on computer and phone','常に最新版。パソコンでもスマホでも','항상 최신 버전, PC와 휴대폰 모두','Luôn mới nhất, dùng trên máy tính và điện thoại'],
'安卓 APK': ['安卓 APK','Android APK','Android APK','안드로이드 APK','APK Android'],
'下載後點開安裝': ['下载后点开安装','Open the downloaded file to install','ダウンロードしたファイルを開いてインストール','내려받은 파일을 열어 설치','Mở tệp vừa tải để cài'],
'手機詢問時，允許安裝未知來源': ['手机询问时，允许安装未知来源','When asked, allow installing from unknown sources','確認が出たら「提供元不明のアプリ」を許可','묻는 창이 뜨면 알 수 없는 출처 허용','Khi được hỏi, cho phép cài từ nguồn không xác định'],
'新版直接覆蓋安裝，資料保留': ['新版直接覆盖安装，数据保留','Install new versions over the old one; data is kept','新版は上書きインストールでデータが残ります','새 버전은 덮어 설치하면 데이터 유지','Cài đè bản mới, dữ liệu được giữ'],
'蘋果 IPA': ['苹果 IPA','iPhone IPA','iPhone 用 IPA','아이폰 IPA','IPA cho iPhone'],
'需要一台電腦和 Sideloadly': ['需要一台电脑和 Sideloadly','Needs a computer and Sideloadly','パソコンと Sideloadly が必要','컴퓨터와 Sideloadly가 필요','Cần máy tính và Sideloadly'],
'用自己的 Apple ID 簽章安裝': ['用自己的 Apple ID 签名安装','Sign and install with your own Apple ID','自分の Apple ID で署名してインストール','본인 Apple ID로 서명해 설치','Ký và cài bằng Apple ID của bạn'],
'免費帳號每 7 天要重裝一次': ['免费账号每 7 天要重装一次','Free accounts must reinstall every 7 days','無料アカウントは7日ごとに再インストール','무료 계정은 7일마다 재설치','Tài khoản miễn phí phải cài lại mỗi 7 ngày'],
'下載 IPA': ['下载 IPA','Download IPA','IPA をダウンロード','IPA 다운로드','Tải IPA'],
'iPhone 不想用電腦的話，選「直接用」再加到主畫面最簡單。各版本的資料分開存放，換版本前請先在「設定」備份。': ['iPhone 不想用电脑的话，选“直接用”再添加到主屏幕最简单。各版本的数据分开存放，换版本前请先在“设置”备份。','On iPhone without a computer, the web version added to your Home Screen is easiest. Each version stores data separately, so back up in Settings before switching.','iPhone でパソコンを使わないなら、Web 版をホーム画面に追加するのが簡単です。版ごとにデータは別なので、乗り換える前に「設定」でバックアップしてください。','아이폰에서 컴퓨터 없이 쓰려면 웹 버전을 홈 화면에 추가하는 게 가장 쉬워요. 버전마다 데이터가 따로라 바꾸기 전에 “설정”에서 백업하세요.','Dùng iPhone không có máy tính thì bản web thêm vào màn hình chính là dễ nhất. Dữ liệu mỗi bản tách riêng, hãy sao lưu trong Cài đặt trước khi đổi.'],
};
const LANGS = ['zh-Hant', 'zh-Hans', 'en', 'ja', 'ko', 'vi'];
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
