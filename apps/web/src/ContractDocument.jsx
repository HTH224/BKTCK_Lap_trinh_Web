import Icon from "./Icon";

function money(value) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(Number(value) || 0);
}

function date(value) {
  if (!value) return "Chưa thống nhất";
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}

function time(value) {
  if (!value) return "Chưa xác nhận";
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function Party({ title, party }) {
  return (
    <section className="contract-doc-party">
      <span>{title}</span>
      <strong>{party?.fullName || "Chưa cập nhật"}</strong>
      <dl>
        <div><dt>Email</dt><dd>{party?.email || "—"}</dd></div>
        <div><dt>Điện thoại</dt><dd>{party?.phone || "—"}</dd></div>
        {party?.identityNumber && <div><dt>CCCD / hộ chiếu</dt><dd>{party.identityNumber}</dd></div>}
        {party?.address && <div><dt>Địa chỉ thường trú</dt><dd>{party.address}</dd></div>}
      </dl>
    </section>
  );
}

export default function ContractDocument({ contract }) {
  const terms = contract.terms || {};
  return (
    <article className="contract-document">
      <header className="contract-document-head">
        <div className="contract-document-mark"><Icon name="building" size={19} /><span>NHÀ TRỌ.APP<small>HỒ SƠ THUÊ NHÀ</small></span></div>
        <div className="contract-document-number"><span>MÃ HỢP ĐỒNG</span><strong>NT-{String(contract._id || "").slice(-8).toUpperCase()}</strong><small>Phiên bản cập nhật {date(contract.updatedAt)}</small></div>
      </header>
      <div className="contract-document-title"><span>DỰ THẢO THỎA THUẬN</span><h3>HỢP ĐỒNG THUÊ NHÀ</h3><p>Ngày tạo hồ sơ: {date(contract.createdAt)}</p></div>

      <div className="contract-document-parties"><Party title="BÊN CHO THUÊ (BÊN A)" party={contract.owner} /><span className="contract-doc-separator"><Icon name="arrow" size={18} /></span><Party title="BÊN THUÊ (BÊN B)" party={contract.tenant} /></div>

      <section className="contract-doc-section">
        <h4><i>01</i> TÀI SẢN THUÊ VÀ THỜI HẠN</h4>
        <p>Bên A đồng ý cho Bên B thuê phòng <strong>{contract.roomSnapshot?.roomNumber || "—"}</strong>, tầng {contract.roomSnapshot?.floor ?? "—"}, diện tích {contract.roomSnapshot?.area ?? "—"} m², tại địa chỉ <strong>{contract.propertyAddress || "Chưa cập nhật"}</strong>.</p>
        <p>Thời hạn thuê là <strong>{terms.durationMonths || "—"} tháng</strong>, từ ngày <strong>{date(terms.startDate)}</strong> đến hết ngày <strong>{date(terms.endDate)}</strong>. Bên A bàn giao phòng vào ngày bắt đầu thuê; hai bên ghi nhận hiện trạng, chỉ số điện nước và tài sản kèm theo khi nhận phòng. Việc gia hạn hoặc thay đổi thời hạn cần được hai bên thống nhất và lưu lại.</p>
      </section>

      <section className="contract-doc-section">
        <h4><i>02</i> GIÁ THUÊ, TIỀN CỌC VÀ THANH TOÁN</h4>
        <div className="contract-finance-grid"><div><span>Tiền thuê mỗi tháng</span><strong>{money(terms.monthlyRent)}</strong></div><div><span>Tiền đặt cọc ({terms.depositMonths ?? 0} tháng)</span><strong>{money(terms.depositAmount)}</strong></div><div><span>Hạn thanh toán</span><strong>Ngày {terms.paymentDueDay || "—"} hằng tháng</strong></div></div>
        <p>Thanh toán bằng <strong>{terms.paymentMethod || "phương thức hai bên thống nhất"}</strong>, vào ngày nêu trên; mỗi khoản thanh toán cần có xác nhận hoặc biên nhận để hai bên đối chiếu. Tiền đặt cọc được xử lý khi kết thúc việc thuê theo thỏa thuận và tình trạng thực tế của phòng.</p>
      </section>

      <section className="contract-doc-section">
        <h4><i>03</i> ĐIỆN, NƯỚC VÀ DỊCH VỤ</h4>
        <div className="contract-utility-grid"><span>Điện <strong>{money(terms.electricityPrice)}/kWh</strong></span><span>Nước <strong>{money(terms.waterPrice)}/m³</strong></span><span>Internet <strong>{money(terms.internetPrice)}/tháng</strong></span></div>
        <p>Chi phí điện, nước được tính theo chỉ số sử dụng và đơn giá đã thống nhất; dịch vụ Internet được tính theo mức phí nêu trên, trừ khi hai bên ghi thỏa thuận khác.</p>
      </section>

      <section className="contract-doc-section">
        <h4><i>04</i> QUYỀN VÀ TRÁCH NHIỆM CỦA CÁC BÊN</h4>
        <ul><li>Bên A bàn giao phòng theo tình trạng hai bên ghi nhận, bảo đảm quyền sử dụng theo mục đích thuê và thông báo trước khi cần vào phòng, trừ tình huống khẩn cấp.</li><li>Bên B thanh toán đúng hạn, giữ gìn phòng và thiết bị được bàn giao, sử dụng đúng mục đích; không tự ý cho thuê lại hoặc thay đổi hiện trạng khi chưa được đồng ý.</li><li>Mỗi bên thông báo sớm cho bên kia khi phát sinh hư hỏng, nguy cơ mất an toàn hoặc cần sửa chữa.</li><li>Hai bên cùng ghi nhận hiện trạng, chỉ số điện nước và tài sản bàn giao tại thời điểm nhận phòng.</li></ul>
      </section>

      <section className="contract-doc-section">
        <h4><i>05</i> CHẤM DỨT VÀ GIẢI QUYẾT BẤT ĐỒNG</h4>
        <p>Khi muốn kết thúc trước hạn hoặc gia hạn, các bên trao đổi và lập xác nhận lưu cùng hồ sơ. Bất đồng được ưu tiên giải quyết bằng thương lượng; nếu không đạt thỏa thuận, các bên thực hiện theo quy định pháp luật hiện hành.</p>
      </section>

      {terms.additionalTerms && <section className="contract-doc-section"><h4><i>06</i> THỎA THUẬN BỔ SUNG</h4><p className="contract-doc-extra">{terms.additionalTerms}</p></section>}

      <div className="contract-doc-signatures">
        <div><span>BÊN A · CHỦ TRỌ</span><strong>{contract.owner?.fullName || "Chủ trọ"}</strong><small>{contract.ownerAcceptedAt ? `Đã chấp nhận lúc ${time(contract.ownerAcceptedAt)}` : "Đang chờ chủ trọ xác nhận"}</small></div>
        <div><span>BÊN B · NGƯỜI THUÊ</span><strong>{contract.tenant?.fullName || "Người thuê"}</strong><small>{contract.tenantAcceptedAt ? `Đã chấp nhận lúc ${time(contract.tenantAcceptedAt)}` : "Đang chờ người thuê xác nhận"}</small></div>
      </div>
      {contract.signedAt && <div className="contract-signed-record"><Icon name="check" size={17} /><span>Hai tài khoản đã xác nhận phiên bản này.<small>Ghi nhận hoàn tất lúc {time(contract.signedAt)}</small></span></div>}
      <footer className="contract-document-foot">Mẫu tham khảo cho đồ án · Lịch sử thao tác được lưu cùng hồ sơ · Hai bên cần rà soát nội dung trước khi sử dụng thực tế.</footer>
    </article>
  );
}
