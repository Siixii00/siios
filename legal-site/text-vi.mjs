// Điều khoản sử dụng, Chính sách quyền riêng tư và Miễn trừ trách nhiệm (tiếng Việt). Số mục, đoạn và gạch đầu dòng
// phải giống text-tc.mjs (tests/unit/legal-pages.test.mjs kiểm tra). Căn cứ pháp lý là văn bản pháp luật Việt Nam.
import { ISSUES_URL, SITE_URL, REPO_URL, LEGAL_SITE_URL } from '../js/core/legal-text.js';
const LAW_SITE = 'https://vbpl.vn'; // Cơ sở dữ liệu quốc gia về pháp luật

export const DISCLAIMER_VI = {
    id: 'disclaimer',
    title: 'Miễn trừ trách nhiệm',
    sections: [
        { h: 'Không theo dõi người dùng', blocks: ['SIIOS không có tài khoản, quảng cáo hay công cụ phân tích theo dõi. Nhà phát triển không theo dõi việc bạn sử dụng và không nhận được tin nhắn, nhân vật hay cài đặt của bạn; chúng chỉ nằm trên thiết bị của bạn. Chỉ những chức năng tùy chọn do chính bạn bật (như "tham gia nghiên cứu", mặc định tắt) mới gửi một lượng dữ liệu hạn chế theo Chính sách quyền riêng tư.'] },
        { h: 'Nội dung do AI tạo', blocks: ['Câu trả lời của nhân vật, sách thế giới, bài đăng, hình ảnh… đều do dịch vụ AI bạn chọn tạo ra, có thể không chính xác, không phù hợp hoặc gây khó chịu. Nhân vật và câu chuyện đều là hư cấu.'] },
        { h: 'Không phải lời khuyên chuyên môn', blocks: ['Các chức năng sức khỏe, đầu tư, chiêm tinh… chỉ để giải trí hoặc tham khảo, không phải lời khuyên y tế, pháp lý, tài chính hay tâm lý. Đừng dựa vào câu trả lời của AI để quyết định việc quan trọng. Trường hợp khẩn cấp, hãy liên hệ người có chuyên môn.'] },
        { h: 'Bạn tự chịu trách nhiệm về nội dung của mình', blocks: ['Nhà phát triển không nhìn thấy và không kiểm duyệt nội dung bạn tạo. Nội dung bạn gửi được xử lý theo chính sách của dịch vụ AI bạn chọn, và việc sử dụng là trách nhiệm của bạn. Giới hạn độ tuổi và bộ lọc có sẵn chỉ hỗ trợ, không hoàn hảo.'] },
        { h: 'Cung cấp theo hiện trạng', blocks: ['SIIOS miễn phí và được cung cấp theo hiện trạng, không bảo đảm không có lỗi, không gián đoạn hay không mất dữ liệu, vì vậy hãy sao lưu thường xuyên. Nhà phát triển không chịu trách nhiệm về thiệt hại do việc sử dụng.'] },
        { h: 'Gửi người mới, và một lời nhờ', blocks: ['Người mới được chào đón và nhà phát triển sẽ cố gắng cung cấp hướng dẫn, nhưng ứng dụng này khó làm quen hơn đa số. Nếu thật sự không hiểu, hãy dán hướng dẫn hoặc thông báo lỗi cho một AI khác và nhờ nó chỉ từng bước.', 'Nhà phát triển không phải bộ phận chăm sóc khách hàng. SIIOS được làm vì nhu cầu nghiên cứu và sở thích cá nhân, không thu bất kỳ khoản tiền nào. Xin đừng hỏi đi hỏi lại cùng một câu.'] }
    ]
};

export const LEGAL_VI = {
    id: 'legal',
    title: 'Điều khoản sử dụng, Chính sách quyền riêng tư và Miễn trừ trách nhiệm',
    summary: 'SIIOS miễn phí và không liên quan gì đến dòng tiền của bạn. Dữ liệu lưu ở đâu, khi nào rời khỏi thiết bị, nội dung do AI tạo và trách nhiệm, cùng các văn bản pháp luật được dẫn.',
    sections: [
        {
            part: 'Tổng quan',
            partId: 'overview',
            h: 'Điểm chính',
            blocks: [
                'SIIOS là ứng dụng web (PWA) do một cá nhân phát triển, miễn phí và công khai mã nguồn (CC BY-NC 4.0, cấm dùng để kinh doanh kiếm lời). Tài liệu này gộp Điều khoản sử dụng, Chính sách quyền riêng tư và Miễn trừ trách nhiệm, chia bốn phần: Phần 1 Điều khoản sử dụng, Phần 2 Chính sách quyền riêng tư, Phần 3 Miễn trừ và giới hạn trách nhiệm, Phần 4 Pháp luật áp dụng và các nội dung khác.',
                [
                    'Bản thân SIIOS không đụng đến tiền của bạn: miễn phí, không thu tiền, không thu hộ chi hộ, không tiếp xúc với thông tin thẻ hay ngân hàng (xem "SIIOS không xử lý tiền").',
                    'Tin nhắn, nhân vật, ký ức và cài đặt được lưu trên thiết bị của bạn. Nhà phát triển không có máy chủ lưu những dữ liệu này, cũng không có tài khoản, quảng cáo hay công cụ theo dõi.',
                    'Chỉ khi bạn tự thiết lập và dùng một chức năng, nội dung liên quan mới được gửi từ thiết bị đến dịch vụ bạn chỉ định (xem Phần 2).',
                    'Nhân vật và cốt truyện là hư cấu do AI tạo, có thể sai và không phải lời khuyên chuyên môn (xem Phần 3).',
                    'Nhà phát triển không nhắn riêng để xin tiền, khóa hay tệp sao lưu. Ai làm vậy là lừa đảo (xem "Cảnh giác lừa đảo").',
                    'Mục "Căn cứ pháp lý" dưới mỗi phần là văn bản được tham khảo (chỉ để tham khảo). Tên và địa chỉ nằm ở mục "Văn bản pháp luật được dẫn" cuối trang.'
                ]
            ]
        },
        {
            h: 'Phạm vi và chấp nhận điều khoản',
            blocks: [
                'Khi dùng SIIOS, bạn được coi là đã đọc và đồng ý với tài liệu này. Nếu không đồng ý, xin đừng sử dụng.',
                'Đây là điều kiện giao dịch chung do nhà phát triển soạn sẵn và công khai cho mọi người dùng. Điều khoản miễn trách nhiệm của bên soạn, tăng trách nhiệm hoặc loại bỏ quyền lợi chính đáng của bạn trái với quy định pháp luật thì không có hiệu lực, và tài liệu này được hiểu theo hướng phù hợp với quy định đó.'
            ],
            law: ['Bộ luật Dân sự 91/2015/QH13, Điều 405 (hợp đồng theo mẫu), Điều 406 (điều kiện giao dịch chung)']
        },
        {
            part: 'Phần 1: Điều khoản sử dụng',
            partId: 'terms',
            h: 'Nội dung dịch vụ',
            blocks: [
                'SIIOS là ứng dụng nhân vật AI chạy trong trình duyệt, miễn phí và cung cấp theo hiện trạng. Chức năng có thể thay đổi hoặc ngừng, không bảo đảm luôn dùng được.',
                'Mã nguồn công bố theo CC BY-NC 4.0 (Ghi công – Phi thương mại 4.0 Quốc tế): được dùng, sửa và chia sẻ khi ghi nguồn, không được dùng cho mục đích thương mại hay kiếm lời. Vui lòng báo cho nhà phát triển trước khi sửa hoặc phát hành lại. Các phiên bản công bố trước ngày 25/12/2026 được cấp theo giấy phép MIT, quyền đã cấp cho các phiên bản đó không bị ảnh hưởng.'
            ]
        },
        {
            h: 'SIIOS không xử lý tiền',
            id: 'no-money',
            blocks: [
                'Bản thân SIIOS không đụng đến tiền của bạn. Ứng dụng miễn phí, không có bản trả phí, thuê bao, mua trong ứng dụng, quảng cáo hay chức năng thanh toán; không giữ, thu hộ, chi hộ tiền; không tiếp xúc với thẻ, tài khoản ngân hàng hay dữ liệu thanh toán và không yêu cầu bạn nhập chúng.',
                [
                    'SIIOS không kinh doanh hoạt động ngân hàng hay trung gian thanh toán phải được cấp phép.',
                    'Các màn hình "ví", "mã thanh toán", "chuyển khoản", "nạp tiền", "quay thẻ", "đầu tư" trong ứng dụng là hình ảnh và con số trong trò chơi, chỉ tồn tại trên thiết bị. Chúng không kết nối với tổ chức tài chính hay dịch vụ thanh toán thật, không phải tiền thật và không đổi ra tiền được. Tỷ lệ quay và bảo hiểm được ghi trên màn hình quay thẻ.',
                    'Nhà phát triển SIIOS không thu phí và không nhờ bạn trả tiền cho ai. Người tự xưng là SIIOS chính thức rồi đòi phí hoặc yêu cầu chuyển tiền không phải chúng tôi (xem "Cảnh giác lừa đảo").',
                    'Phí và lượng sử dụng bạn trả cho dịch vụ AI của bên thứ ba (như OpenAI, Google) là việc giữa bạn và dịch vụ đó. SIIOS không tính phí, không thu hộ và không bảo đảm dịch vụ đó luôn miễn phí.'
                ]
            ],
            law: ['Luật Các tổ chức tín dụng 32/2024/QH15 (hoạt động ngân hàng phải được cấp phép)', 'Nghị định 52/2024/NĐ-CP về thanh toán không dùng tiền mặt (dịch vụ trung gian thanh toán)']
        },
        {
            h: 'Điều kiện sử dụng và độ tuổi',
            blocks: [
                'Một số nội dung chỉ dành cho người từ đủ 18 tuổi, xác định theo ngày sinh bạn tự nhập; đây là tự khai, không phải xác minh danh tính. Hãy khai trung thực và đừng tìm cách vượt giới hạn tuổi.',
                'Người từ đủ 18 tuổi là người thành niên. Người chưa thành niên cần được cha mẹ hoặc người đại diện theo pháp luật đồng ý trước khi dùng. Nếu dưới 18 tuổi, một số nội dung bị khóa và tự mở vào ngày bạn đủ 18.',
                'SIIOS không được thiết kế cho trẻ từ 13 tuổi trở xuống. Xin đừng để các em sử dụng.',
                'Cấm tạo, nhập hoặc phát tán nội dung tình dục có nhân vật chưa thành niên. Ứng dụng tự phát hiện và chặn nhưng không bảo đảm tuyệt đối, trách nhiệm vẫn thuộc người dùng.'
            ],
            law: ['Bộ luật Dân sự 2015, Điều 20 (người thành niên từ đủ 18 tuổi), Điều 21 (người chưa thành niên)', 'Luật Trẻ em 102/2016/QH13']
        },
        {
            h: 'Quy tắc sử dụng và trách nhiệm của bạn',
            blocks: [
                ['Tuân thủ điều khoản của mọi dịch vụ bạn dùng.', 'Không nhập dữ liệu bạn không có quyền cung cấp (như đời tư hay bí mật của người khác).', 'Trước khi nhập hình ảnh, hãy bảo đảm bạn có quyền sử dụng.', 'Cấm sao chép nguyên thẻ nhân vật của người khác. Phải được tác giả đồng ý trước khi nhập. Đánh dấu "thẻ này của tôi hoặc tôi đã được tác giả đồng ý" nghĩa là bạn cam kết điều đó đúng và chịu trách nhiệm.', 'Thẻ nhân vật được nhập sẽ ghi nguồn và tác giả gốc, không xuất hay chia sẻ được. Cũng đừng chuyển hoặc công khai nội dung thẻ của người khác bằng cách khác (tệp sao lưu, sao chép dán, ảnh chụp màn hình).', 'Sách thế giới cũng vậy: phải được tác giả đồng ý trước khi nhập sách của người khác (kể cả gói tài nguyên SIIOS lấy bằng khóa) và đánh dấu "sách này của tôi hoặc tôi đã được tác giả đồng ý". Sách được nhập ghi nguồn và tác giả, không xuất hay chia sẻ được.', 'Không dùng để vi phạm pháp luật, quấy rối, xâm phạm quyền của người khác, hoặc tạo nội dung trái pháp luật nơi bạn ở.']
            ],
            law: ['Luật Sở hữu trí tuệ 50/2005/QH11 (đã sửa đổi), Điều 6 (căn cứ phát sinh quyền), Điều 25 (trường hợp ngoại lệ không phải xin phép)']
        },
        {
            h: 'Cộng đồng và quy tắc cộng đồng',
            id: 'community',
            blocks: [
                'Cộng đồng SIIOS do nhà phát triển và quản trị viên tình nguyện duy trì, không phải bộ phận hỗ trợ khách hàng và không cam kết thời gian trả lời. Phát ngôn của thành viên là của riêng họ, không đại diện cho nhà phát triển; nhà phát triển không chịu trách nhiệm về lời nói hay tranh chấp giữa các thành viên. Quản trị viên có thể xóa tin hoặc mời thành viên rời đi để giữ trật tự.',
                ['Chủ yếu nói về SIIOS và sáng tác, giao lưu thân thiện.', 'Không công kích cá nhân, không bàn chính trị, không nhắm vào vùng miền, ngôn ngữ hay dân tộc nào.', 'Không đăng khóa API, tệp sao lưu (có lịch sử trò chuyện, tệp cũ còn có khóa) hay thông tin cá nhân của bất kỳ ai.']
            ]
        },
        {
            h: 'Dịch vụ bên thứ ba, không chính thức và nhãn hiệu',
            blocks: [
                'SIIOS là dự án mã nguồn mở miễn phí của cá nhân, không thuộc công ty hay tổ chức nào. Các màn hình mạng xã hội, video, mua sắm và trò chơi trong ứng dụng (tên và giao diện như Instagram, YouTube, Bilibili, Genshin Impact) là mô phỏng hoặc hiển thị dữ liệu công khai, không phải sản phẩm chính thức, không hợp tác, trực thuộc hay được công nhận. Tên và nhãn hiệu thuộc chủ sở hữu tương ứng.'
            ]
        },
        {
            h: 'Cảnh giác lừa đảo',
            id: 'anti-scam',
            blocks: [
                'SIIOS miễn phí, không có tài khoản, hội viên hay khoản thu nào. Vì vậy ai yêu cầu bạn trả tiền, nạp, đăng ký thuê bao, hoặc xin khóa, tệp sao lưu, mã xác minh đều không phải nhà phát triển hay kênh chính thức.',
                [
                    'Nhà phát triển không chủ động nhắn riêng và không xin tiền, khóa API, tệp sao lưu, token, mật khẩu hay mã xác minh qua tin nhắn riêng, email, SMS hay mạng xã hội. Quản trị viên cộng đồng cũng không.',
                    'Địa chỉ chính thức của SIIOS chỉ gồm ' + SITE_URL + ', trang dự án GitHub ' + REPO_URL + ' và trang chứa tài liệu này ' + LEGAL_SITE_URL + '. Báo lỗi tại GitHub Issues: ' + ISSUES_URL + '. Đừng bấm hay cài những trang, liên kết, tệp cài đặt khác tự xưng "chính thức", hoặc "bản bẻ khóa", "bản sửa đổi".',
                    'Không có "SIIOS bản trả phí", "hội viên", "nạp hộ", "mở khóa chức năng" hay "khôi phục dữ liệu hộ". Ai nói vậy là lừa đảo.',
                    'Đừng đưa khóa API hay tệp sao lưu cho bất kỳ ai, đừng dán vào cộng đồng hay Issue. Nếu lỡ lộ, hãy hủy khóa ngay trong trang quản lý của dịch vụ AI đó và tạo khóa mới.',
                    'Gặp tin nhắn đáng ngờ: đừng trả lời, đừng chuyển tiền hay cung cấp thông tin; chụp màn hình và báo cho nền tảng. Tại Việt Nam có thể phản ánh qua đầu số 156; nếu đã bị lừa, hãy trình báo cơ quan công an.'
                ]
            ],
            law: ['Bộ luật Hình sự 100/2015/QH13 (sửa đổi 2017), Điều 174 (lừa đảo chiếm đoạt tài sản)']
        },
        {
            h: 'Quyền sở hữu trí tuệ và giấy phép',
            blocks: [
                'Nội dung bạn tạo (trò chuyện, nhân vật, thiết kế…) vẫn là của bạn. Quyền tác giả phát sinh khi tác phẩm được sáng tạo, và việc dùng SIIOS không làm nhà phát triển có được nội dung của bạn.',
                'Nội dung do AI tạo có được bảo hộ hay không và thuộc về ai tùy nơi và từng trường hợp. SIIOS không bảo đảm bạn có thể yêu cầu quyền, cũng không bảo đảm nội dung không xâm phạm quyền người khác. Hãy tự kiểm tra trước khi công bố hoặc dùng cho thương mại.',
                'Mã SIIOS công bố theo CC BY-NC 4.0. Phông chữ, biểu tượng, thư viện đi kèm có giấy phép riêng; toàn văn nằm trong thư mục assets/vendor/licenses của dự án, danh sách ở trang "Ghi công và giấy phép mã nguồn mở".',
                'Việc trích dẫn hay sử dụng tác phẩm của người khác có được phép hay không tùy mục đích, tính chất, lượng sử dụng và ảnh hưởng đến việc khai thác bình thường của tác phẩm. Đừng sao chép phần lớn; bạn tự chịu trách nhiệm.'
            ],
            law: ['Luật Sở hữu trí tuệ, Điều 6 (quyền tác giả phát sinh khi tác phẩm được sáng tạo), Điều 25 (ngoại lệ)']
        },
        {
            h: 'Gói tài nguyên và thư viện SIIOS',
            blocks: [
                'Thư viện SIIOS là dịch vụ miễn phí tùy chọn: tác giả mã hóa và tải lên sách thế giới, thẻ nhân vật, giao diện trò chuyện, nhãn dán, liên kết tải phông chữ; người khác lấy bằng khóa. Thư viện chỉ lưu nội dung đã mã hóa, không xem và không kiểm duyệt được.',
                ['Người tải lên phải cam kết đó là sáng tác của mình hoặc đã được tác giả gốc đồng ý chia sẻ. Đừng tải lên tác phẩm sao chép của người khác.', 'Thư viện không nhận thẻ nhân vật SillyTavern có sẵn: trang tác giả không nhận tệp thẻ hay sách thế giới, nội dung chỉ được gõ hoặc dán. Nội dung có chữ SillyTavern, thẻ tửu quán, hoặc mang dấu hiệu riêng của SillyTavern không tải lên được và ứng dụng cũng không nhập.', 'Trừ nhãn dán, gói tài nguyên không chứa hình ảnh (do bản quyền); hình trong sách thế giới và thẻ bị tự động gỡ khi tải lên. Ảnh đại diện do người đọc tự đặt trong ứng dụng và chỉ lưu trên máy. Nhãn dán phải là thứ bạn có quyền chia sẻ, không được chứa nội dung tình dục về nhân vật dưới 18 tuổi hay người thật. Phông chữ chỉ chia sẻ liên kết tải, thư viện không lưu tệp phông.', 'Người tải lên có thể sửa hoặc xóa bản trên mạng bằng mã quản lý. Xóa chỉ xóa bản trên mạng, bản đã tải về không xóa được; mất mã quản lý thì không sửa hay xóa được.'],
                'Tác giả gốc tự xử lý: sau khi xem nội dung bằng khóa, tác giả gốc có thể chọn "Tôi là tác giả gốc" trên trang thư viện và kèm nguồn. Gói đó lập tức ngừng cho tải mới và hiện biểu mẫu đề nghị tác giả SIIOS xóa. Người tải lên có 7 ngày để phản đối bằng mã quản lý. Không phản đối thì xóa vĩnh viễn và ghi lại dấu vân tay nội dung để không thể tải lên hay nhập lại y nguyên. Nếu có tranh chấp, tác giả SIIOS xử lý và quyết định của tác giả SIIOS là kết luận.',
                'Gói tài nguyên không lấy từ thư viện SIIOS (tệp, mã dán) không do SIIOS duy trì và SIIOS không chịu trách nhiệm; bạn tự chịu trách nhiệm và rủi ro, ứng dụng sẽ yêu cầu bạn xác nhận trước khi nhập.',
                'Thư viện cung cấp theo hiện trạng, không bảo đảm tồn tại mãi hay nội dung luôn dùng được; để chống lạm dụng có thể giới hạn số lần tải lên hoặc tạm ngừng.'
            ]
        },
        {
            part: 'Phần 2: Chính sách quyền riêng tư',
            partId: 'privacy',
            h: 'Phạm vi và căn cứ pháp lý',
            blocks: [
                'Phần này giải thích SIIOS xử lý thông tin liên quan đến bạn thế nào. Dữ liệu cá nhân là thông tin giúp xác định một người, như họ tên, ngày sinh, cách liên lạc.',
                'SIIOS là chương trình chạy trong trình duyệt của bạn: trò chuyện, nhân vật, ký ức và cài đặt được xử lý trên thiết bị của bạn, nhà phát triển không thu thập.',
                'Chỉ vài chức năng tùy chọn mới đưa dữ liệu cho nhà phát triển: biểu mẫu liên hệ và bản ghi chống lạm dụng của thư viện SIIOS, mã ẩn danh của "tham gia nghiên cứu" (xem "Thu thập, sử dụng và quyền của bạn"). Mục đích được công bố tại đây, và chỉ khi bạn tự nhập và đồng ý.'
            ],
            law: ['Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15 (hiệu lực từ 01/01/2026)']
        },
        {
            h: 'Dữ liệu lưu trên thiết bị của bạn',
            blocks: [
                ['Lịch sử và tin nhắn trò chuyện, nhân vật và hồ sơ người dùng, ký ức, sách thế giới.', 'Cài đặt: gồm địa chỉ dịch vụ AI và khóa API bạn nhập, token của GitHub, Notion, Discord Worker…', 'Ngày sinh bạn nhập: chỉ dùng để xác định đã đủ 18 tuổi chưa và chỉ lưu trên thiết bị này.', 'Liên kết hoặc ảnh bạn thêm, tiến độ và ghi chép trong trò chơi.', 'Ảnh thu nhỏ trong trình chuyển ứng dụng: bản giản lược của màn hình, chữ được vẽ thành thanh màu, không có chữ thật, nhưng có thể có ảnh nhỏ như ảnh đại diện.'],
                'Những dữ liệu này lưu trong IndexedDB và localStorage của trình duyệt (và bộ nhớ đệm Service Worker để dùng ngoại tuyến). SIIOS không đặt cookie theo dõi. Xóa dữ liệu trang web của trình duyệt, gỡ ứng dụng trên màn hình chính hoặc dùng "Xóa toàn bộ dữ liệu" sẽ xóa chúng.',
                'Khóa API và token nằm trong trình duyệt của bạn. Tệp sao lưu không chứa chúng, khôi phục trên máy khác phải nhập lại; tệp tạo trước ngày 27/12/2026 vẫn còn khóa. Tệp sao lưu có trò chuyện và nhân vật của bạn, hãy giữ cẩn thận và đừng dùng SIIOS trên máy dùng chung.'
            ]
        },
        {
            h: 'Khi nào dữ liệu rời khỏi thiết bị',
            blocks: [
                'Những việc sau chỉ xảy ra khi bạn thiết lập hoặc dùng chức năng đó; không dùng thì không gửi.',
                [
                    'Dịch vụ AI trò chuyện (địa chỉ bạn nhập trong "Cài đặt API trò chuyện", ví dụ dịch vụ tương thích OpenAI, Google Gemini): trò chuyện, tạo nội dung trong các ứng dụng, AI viết sách thế giới, tóm tắt trò chuyện sẽ gửi nội dung trò chuyện, thiết lập nhân vật, sách thế giới, ký ức (tùy chức năng) và tên của bạn. Chức năng xem ảnh gửi liên kết hoặc dữ liệu ảnh.',
                    'Mô hình nhúng (tìm ký ức theo nghĩa, tùy chọn): văn bản ký ức được gửi đến dịch vụ nhúng bạn đặt.',
                    'Worker bạn tự triển khai (giọng nói và ảnh từ dịch vụ tổng hợp, công cụ MCP, bot Discord, tham gia nghiên cứu): dữ liệu đến tài khoản Cloudflare của bạn, Worker chuyển tiếp theo cài đặt đến Cloudflare Workers AI hoặc bên thứ ba bạn chỉ định.',
                    'Sao lưu: GitHub (kho riêng tư của bạn, dùng token của bạn) và Google Drive (cần bạn cho phép). Tệp sao lưu có trò chuyện, nhân vật, ký ức, cài đặt; không có khóa API, token đăng nhập hay cookie.',
                    'Thông báo đẩy (tùy chọn, mặc định tắt): sau khi bật ở "Cài đặt → Thông báo đẩy", thiết bị giao cho máy chủ đẩy do bạn tự triển khai trên Cloudflare, và máy chủ lưu: mã thiết bị ngẫu nhiên, đăng ký đẩy của trình duyệt (địa chỉ và khóa mã hóa), tối đa 50 thông báo chưa gửi (thời gian, tiêu đề, nội dung, trang cần mở). Nội dung có thể là lời nhân vật muốn gửi, lịch hoặc tên quán giao đồ ăn. Máy chủ không nhận khóa AI, toàn bộ trò chuyện hay ký ức. Thông báo bị xóa sau khi gửi; đăng ký được giữ đến khi bạn tắt hoặc dịch vụ đẩy báo không còn hiệu lực. Việc gửi đi qua Apple, Google…, nội dung được mã hóa. Nhà phát triển không chạy máy chủ đẩy và không nhận được dữ liệu này; nếu bạn nhập máy chủ người khác dựng, người đó xem được thời gian và nội dung thông báo.',
                    'Giọng nói và micrô (tùy chọn): gọi thoại, tin nhắn thoại và tìm bằng giọng nói dùng micrô (cần bạn cho phép). Khi gọi, lời bạn nói được gửi đến dịch vụ chép lời bạn chọn, câu nhân vật đọc được gửi đến dịch vụ đọc bạn chọn (như Fish Audio, Google Gemini, ElevenLabs, Groq, Microsoft Azure, dịch vụ bạn nhập địa chỉ hoặc dịch vụ của riêng bạn), dùng khóa của bạn. Nếu chọn tính năng có sẵn của trình duyệt thì máy hoặc trình duyệt xử lý; nhận dạng giọng nói của trình duyệt có thể gửi âm thanh đến máy chủ hãng. Bản ghi cuộc gọi chỉ lưu trên thiết bị, không vào tệp sao lưu, xóa được trong lịch sử gọi và "Xóa toàn bộ dữ liệu" cũng xóa; tin nhắn thoại là một phần lịch sử trò chuyện nên có trong tệp sao lưu.',
                    'Tạo giọng của riêng bạn (tùy chọn): khi bấm "Tải lên và tạo giọng", đoạn giọng bạn ghi hoặc chọn được gửi đến tài khoản Fish Audio của bạn để tạo giọng riêng tư. SIIOS không có chức năng xóa và "Xóa toàn bộ dữ liệu" cũng không xóa được, hãy xóa tại Fish Audio. Chỉ dùng giọng của mình hoặc giọng mà chủ nhân đồng ý cho dùng.',
                    'Đồng bộ Notion, đồng bộ hoạt động giữa thiết bị (GitHub Gist), tích hợp Discord: đều tùy chọn, chỉ kết nối sau khi bật.',
                    'Tham gia nghiên cứu (tùy chọn, mặc định tắt): chỉ gửi mã ẩn danh, số tuần và tên các ứng dụng đã dùng trong tuần, không có nội dung hay dữ liệu cá nhân; người dưới 18 không thấy và không gửi, có thể rút bất cứ lúc nào.',
                    'Gửi vị trí: khi gửi vị trí trong trò chuyện, dùng định vị của trình duyệt (cần cho phép), vị trí trở thành một phần nội dung; bản đồ do OpenStreetMap cung cấp.',
                    'Thời tiết và "bối cảnh đời thực": dùng tên thành phố bạn nhập (hoặc vị trí bạn cho phép) để hỏi Open-Meteo thời tiết và mã địa lý.',
                    'Khi bấm "Tải lên" để đưa ảnh đại diện lên kho ảnh, ảnh được gửi đến catbox.moe (kho ảnh miễn phí của bên thứ ba, liên kết công khai).',
                    'Ứng dụng mạng xã hội, video, tin tức: nội dung Twitter và Bilibili lấy từ bộ đệm công khai được cập nhật định kỳ trong kho GitHub của dự án, thêm API công khai của Hacker News; ảnh mẫu trong ứng dụng Instagram từ Unsplash. Video YouTube, Bilibili và bài, danh sách SoundCloud bạn dán vào ứng dụng nhạc dùng trình phát nhúng của họ, các trang đó có thể đặt cookie hoặc ghi lại việc xem, nghe.',
                    'Thư viện SIIOS (tùy chọn, nhà phát triển chạy trên Cloudflare): khi bấm "Lấy từ thư viện" ở "World Info → Nhập bằng khóa", ứng dụng tính một chiều khóa bạn nhập thành "mã tra cứu" để xin gói đã mã hóa; khóa không được gửi đi, thư viện không xem được nội dung, không ghi ai đọc gì và không lưu IP. Khi nhập, ứng dụng tải "danh sách gỡ" công khai (dấu vân tay nội dung) và so trên máy bạn nên thư viện không biết bạn nhập gì. Khi tác giả tải lên, tác giả gốc khiếu nại hoặc gửi biểu mẫu, Cloudflare Turnstile kiểm tra bạn không phải bot và đếm số lần mỗi ngày bằng mã băm IP đổi muối hằng ngày (xóa trong hai ngày, không khôi phục được IP). Nội dung biểu mẫu và email trả lời bạn để lại được gửi qua email cho nhà phát triển. Bản nháp, khóa, mã quản lý trên trang tác giả chỉ nằm trong trình duyệt của tác giả. Khi bạn tải phông chữ được chia sẻ, trình duyệt tải trực tiếp từ trang đó và trang đó thấy IP của bạn.'
                ],
                'Trong các kết nối trên, bên kia thấy địa chỉ IP và thông tin trình duyệt của bạn và xử lý theo chính sách riêng của họ. Ngoài ra, ứng dụng đặt trên GitHub Pages, tài liệu này trên Cloudflare Pages; họ ghi thông tin kết nối thông thường theo chính sách của họ.'
            ]
        },
        {
            h: 'Dịch vụ AI của bên thứ ba',
            blocks: [
                'SIIOS không cung cấp mô hình hay dịch vụ AI: trò chuyện và tạo nội dung do dịch vụ bên thứ ba bạn chọn và kết nối thực hiện; nội dung, chất lượng và việc tuân thủ thuộc trách nhiệm nhà cung cấp.',
                'Dịch vụ AI bạn chọn xử lý nội dung bạn gửi theo chính sách riêng, có thể lưu lại và có thể dùng để cải thiện mô hình. Hãy đọc chính sách trước và đừng gửi thông tin cá nhân bạn không muốn họ biết. Nhà phát triển SIIOS không xem và không kiểm soát được.',
                'Dịch vụ AI bạn kết nối bằng địa chỉ, cũng như các lối tắt trong "Cài đặt mô hình nhúng" (Google Gemini, Jina AI, Mistral…) đều là bên thứ ba. Nếu kết nối dịch vụ dùng chung do người khác dựng, họ xem được toàn bộ nội dung bạn gửi, đừng dùng cho việc riêng tư hay nhạy cảm.'
            ]
        },
        {
            h: 'Thu thập, sử dụng và quyền của bạn',
            id: 'rights',
            blocks: [
                'Nhà phát triển chỉ nhận dữ liệu trong hai trường hợp dưới đây, đều tùy chọn; không bật thì không có.',
                [
                    'Tham gia nghiên cứu: bên thu thập là nhà phát triển SIIOS (cá nhân; cách liên hệ xem "Cập nhật tài liệu và liên hệ"). Mục đích: biết chức năng nào được dùng để ưu tiên cải thiện. Dữ liệu: mã ẩn danh ngẫu nhiên, số tuần (không có thời điểm), tên ứng dụng đã dùng trong tuần (danh sách cố định, không có nội dung); không có tên, liên hệ, IP hay thông tin thiết bị. Người dưới 18 không thấy và không gửi; mặc định tắt, có thể rút và yêu cầu xóa dữ liệu của mã đó bất cứ lúc nào.',
                    'Thư viện SIIOS: mục đích: cung cấp tải gói, chống lạm dụng, xử lý gỡ bỏ và liên hệ. Dữ liệu: mã tra cứu (tính một chiều, không gửi khóa), mã băm IP đổi muối hằng ngày (xóa trong hai ngày, không khôi phục được), nội dung và email bạn tự nguyện điền trong biểu mẫu; email chỉ dùng để trả lời.'
                ],
                'Thời gian, nơi lưu, đối tượng và cách dùng: chỉ nhà phát triển dùng cho mục đích trên, lưu trong dịch vụ Cloudflare của nhà phát triển (máy chủ Cloudflare đặt khắp thế giới), không bán và không cung cấp cho người khác.',
                'Quyền của bạn: được biết, đồng ý hoặc không, rút lại đồng ý, xem, chỉnh sửa, yêu cầu cung cấp, xóa, hạn chế hoặc phản đối việc xử lý dữ liệu cá nhân. Hãy mở Issue trên GitHub; nếu cần thông tin nhận dạng hay liên hệ, đừng dán vào Issue công khai, chúng tôi sẽ hướng dẫn cách liên lạc phù hợp.',
                'Nếu không cung cấp: hai mục trên đều tùy chọn, không dùng thì không gửi gì và không ảnh hưởng chức năng khác. Dữ liệu trên thiết bị do bạn kiểm soát, bạn tự xem, sao lưu, sửa hoặc xóa bất cứ lúc nào.'
            ],
            law: ['Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15, Điều 4 (quyền và nghĩa vụ của chủ thể dữ liệu)']
        },
        {
            h: 'Độ tuổi và trẻ em',
            blocks: [
                'Lần mở đầu tiên, bạn được hỏi ngày sinh, chỉ lưu trên thiết bị này để xác định đã đủ 18 tuổi chưa; dưới 18, một số nội dung bị khóa. Đây là tự khai, không phải xác minh danh tính.',
                'SIIOS không được thiết kế cho trẻ từ 13 tuổi trở xuống, xin đừng để các em dùng; người chưa thành niên cần được cha mẹ hoặc người đại diện đồng ý (xem "Điều kiện sử dụng và độ tuổi").'
            ],
            law: ['Luật Trẻ em 102/2016/QH13; Bộ luật Dân sự 2015, Điều 20, Điều 21']
        },
        {
            h: 'Sao lưu, xóa và quyền kiểm soát của bạn',
            blocks: [
                ['Sao lưu: ở "Cài đặt → Sao lưu và khôi phục" có thể tải tệp sao lưu, hoặc sao lưu lên GitHub hay Google Drive của bạn.', 'Xóa: "Cài đặt → Sao lưu và khôi phục → Xóa toàn bộ dữ liệu" xóa trò chuyện, nhân vật, ký ức, cài đặt, khóa API và ngày sinh trên thiết bị này; không khôi phục được, ứng dụng trở về như lần mở đầu.', 'Bản trên đám mây không bị xóa: dữ liệu đã lưu ở GitHub, Google Drive, Notion, Worker hay dịch vụ AI phải xóa tại dịch vụ đó.', 'Tắt thông báo đẩy: "Cài đặt → Thông báo đẩy → Tắt" hủy đăng ký của thiết bị và yêu cầu máy chủ đẩy xóa đăng ký cùng thông báo đã hẹn. Nếu lúc đó không kết nối được, dữ liệu có thể còn; khi có mạng hãy bật rồi tắt lại, hoặc xóa máy chủ đẩy trong tài khoản Cloudflare của bạn. "Xóa toàn bộ dữ liệu" sẽ tắt giúp bạn trước. Gỡ ứng dụng hay xóa dữ liệu trình duyệt không báo cho máy chủ, hãy tắt thông báo trước.', 'Bạn luôn có thể không thiết lập, tắt hoặc không dùng bất kỳ chức năng kết nối nào ở trên.']
            ]
        },
        {
            h: 'An toàn dữ liệu và chuyển dữ liệu ra nước ngoài',
            blocks: [
                'Máy chủ của dịch vụ AI và sao lưu bạn chọn có thể ở quốc gia khác. Dữ liệu được chuyển xuyên biên giới và xử lý theo luật, chính sách nơi đó; SIIOS không kiểm soát và không bảo đảm an toàn được, chỉ nên kết nối dịch vụ bạn tin cậy.',
                'Khóa và tệp sao lưu là dữ liệu cần bảo vệ nhất: đừng đưa người khác, đừng để nơi công khai, đừng dùng trên máy dùng chung (xem "Cảnh giác lừa đảo").'
            ]
        },
        {
            part: 'Phần 3: Miễn trừ và giới hạn trách nhiệm',
            partId: 'liability',
            h: 'Nội dung do AI tạo và lời khuyên chuyên môn',
            blocks: [
                ['Câu trả lời của nhân vật, sách thế giới, bài đăng, kịch bản, hình ảnh, âm nhạc… do dịch vụ AI bạn chọn tạo, có thể không chính xác, không phù hợp hoặc gây khó chịu.', 'Nhân vật và cốt truyện là hư cấu.', 'Không phải lời khuyên y tế, pháp lý, tài chính, tâm lý hay chuyên môn khác. Ghi chép sức khỏe, mô phỏng đầu tư, cung hoàng đạo, tử vi chỉ để chơi hoặc tham khảo. Tình huống khẩn cấp hay nghiêm trọng, hãy tìm người chuyên môn hoặc đường dây hỗ trợ tại địa phương.'],
                'Xin đừng dựa vào câu trả lời của AI để quyết định việc quan trọng.'
            ]
        },
        {
            h: 'Bạn tự chịu trách nhiệm về nội dung',
            blocks: [
                'Nhà phát triển không xem và không kiểm duyệt được nội dung được tạo. Nội dung bạn gửi được xử lý theo chính sách của dịch vụ AI bạn chọn, việc sử dụng là trách nhiệm của bạn. Giới hạn độ tuổi và bộ lọc có sẵn chỉ hỗ trợ, không hoàn hảo.',
                'Nếu nội dung bạn nhập, chia sẻ hoặc công khai xâm phạm quyền của người khác, trách nhiệm thuộc về bạn.'
            ]
        },
        {
            h: 'Cung cấp theo hiện trạng và giới hạn trách nhiệm',
            blocks: [
                'SIIOS miễn phí, cung cấp theo hiện trạng, không bảo đảm không lỗi, không gián đoạn hay không mất dữ liệu, hãy tự sao lưu thường xuyên. Trong phạm vi pháp luật cho phép, nhà phát triển không chịu trách nhiệm về thiệt hại do dùng hoặc không dùng được SIIOS.',
                'Giới hạn này có ranh giới pháp lý: không áp dụng cho trách nhiệm do lỗi cố ý của nhà phát triển.',
                'Nếu một điều khoản miễn hoặc giới hạn trách nhiệm không có hiệu lực thì chỉ điều khoản đó vô hiệu, phần còn lại vẫn có hiệu lực. Trách nhiệm không thể loại trừ theo pháp luật (như quy định bắt buộc bảo vệ người tiêu dùng, dữ liệu cá nhân nơi bạn ở) không bị tài liệu này ảnh hưởng.'
            ],
            law: ['Bộ luật Dân sự 2015, Điều 405 khoản 3; Luật Bảo vệ quyền lợi người tiêu dùng 19/2023/QH15, Điều 25 (điều khoản không được phép)']
        },
        {
            part: 'Phần 4: Pháp luật áp dụng và nội dung khác',
            partId: 'general',
            h: 'Pháp luật áp dụng và tranh chấp',
            blocks: [
                'Tài liệu này áp dụng pháp luật nơi bạn ở. Các văn bản được dẫn (bản tiếng Việt dẫn pháp luật Việt Nam) chỉ để tham khảo, không nhất thiết áp dụng cho bạn. Quy định bắt buộc bảo vệ bạn tại nơi bạn ở không bị loại trừ bởi tài liệu này. Có vấn đề, xin mở Issue trên GitHub trước.'
            ]
        },
        {
            h: 'Cập nhật tài liệu và liên hệ',
            blocks: [
                'Tài liệu có các bản tiếng Trung phồn thể, Trung giản thể, Anh, Nhật, Hàn, Việt và Thái, mỗi bản dẫn pháp luật phù hợp với người đọc ngôn ngữ đó. Nếu khác nhau, bản bạn đọc được áp dụng.',
                'Khi tài liệu thay đổi, nội dung trang này và ngày "Cập nhật lần cuối" sẽ thay đổi.',
                'Câu hỏi hoặc góp ý xin mở Issue trên GitHub: ' + ISSUES_URL
            ]
        },
        {
            h: 'Văn bản pháp luật được dẫn',
            id: 'laws',
            blocks: [
                'Dưới đây là các văn bản được tài liệu này dẫn, chỉ để tham khảo. Pháp luật có thể được sửa đổi, hãy xem bản đang có hiệu lực. Tài liệu do nhà phát triển tự tổng hợp theo hiểu biết của mình, không phải tư vấn pháp lý; cần ý kiến pháp lý, hãy hỏi luật sư.',
                [
                    'Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15: https://congbao.chinhphu.vn/van-ban/luat-so-91-2025-qh15-45578/57730.htm',
                    'Bộ luật Dân sự 91/2015/QH13: ' + LAW_SITE + '/van-ban/chi-tiet/x--95942',
                    'Bộ luật Hình sự 100/2015/QH13: ' + LAW_SITE,
                    'Luật Sở hữu trí tuệ 50/2005/QH11: ' + LAW_SITE,
                    'Luật Bảo vệ quyền lợi người tiêu dùng 19/2023/QH15: ' + LAW_SITE,
                    'Luật Các tổ chức tín dụng 32/2024/QH15 và Nghị định 52/2024/NĐ-CP: ' + LAW_SITE,
                    'Luật Trẻ em 102/2016/QH13: ' + LAW_SITE
                ]
            ]
        }
    ]
};
