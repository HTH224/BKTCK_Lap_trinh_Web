import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import Icon from "./Icon";
import ContractComposer from "./ContractComposer";
import ContractDocument from "./ContractDocument";

const statusInfo = {
  pending_owner: { label: "Chờ chủ trọ duyệt", style: "pending" },
  pending_tenant: { label: "Chờ người thuê xác nhận", style: "waiting" },
  signed: { label: "Hai bên đã xác nhận", style: "signed" },
  rejected: { label: "Đã từ chối", style: "closed" },
  cancelled: { label: "Đã hủy", style: "closed" },
};

function money(value) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(Number(value) || 0);
}

function date(value) {
  if (!value) return "";
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

export default function ContractManagement() {
  const { apiRequest, user } = useAuth();
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingContract, setEditingContract] = useState(null);

  const loadContracts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await apiRequest("/api/contracts");
      setContracts(result.contracts || []);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [apiRequest]);

  useEffect(() => { loadContracts(); }, [loadContracts]);

  async function action(contract, name, body = {}) {
    setError("");
    setSaving(true);
    try {
      const result = await apiRequest(`/api/contracts/${contract._id}/${name}`, { method: "POST", body });
      setContracts((current) => current.map((item) => item._id === result.contract._id ? result.contract : item));
      const messages = {
        accept: "Đã duyệt điều khoản. Hợp đồng đang chờ người thuê xác nhận cuối cùng.",
        reject: "Đã từ chối đề nghị và trả phòng về trạng thái còn trống.",
        cancel: "Đã hủy đề nghị thuê.",
        counter: "Đã gửi điều khoản điều chỉnh cho người thuê.",
      };
      setNotice(contract.renewalOf && name === "accept"
        ? "Đã duyệt yêu cầu gia hạn. Đang chờ người thuê xác nhận điều khoản mới."
        : contract.renewalOf && name === "reject"
          ? "Đã từ chối yêu cầu gia hạn. Hợp đồng hiện tại vẫn được giữ nguyên."
          : messages[name] || "Đã cập nhật hợp đồng.");
      setEditingContract(null);
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setSaving(false);
    }
  }

  async function submitCounter(payload) {
    await action(editingContract, "counter", payload);
  }

  const pendingCount = contracts.filter((item) => item.status === "pending_owner").length;

  return (
    <section className="contract-management">
      <div className="contract-page-heading"><div><span className="section-kicker">THỎA THUẬN VÀ LỊCH SỬ</span><h2>Hợp đồng thuê nhà</h2><p>Xem đề nghị thuê, thương lượng điều khoản và theo dõi xác nhận của hai bên.</p></div><div className="contract-heading-count"><strong>{contracts.length}</strong><span>hồ sơ · {pendingCount} cần duyệt</span></div></div>

      <div className="contract-admin-note"><Icon name="lock" size={16} /><span>Chỉ chủ trọ mới duyệt, sửa điều khoản hoặc từ chối đề nghị. Người thuê tự xác nhận phiên bản cuối bằng tài khoản của họ.</span></div>
      {error && <div className="notice error-notice"><span>{error}</span><button type="button" onClick={() => setError("")} aria-label="Đóng"><Icon name="close" size={16} /></button></div>}
      {notice && <div className="notice success-notice"><Icon name="check" size={16} /><span>{notice}</span></div>}

      {loading ? <div className="contract-empty"><span className="spinner" /> Đang tải hợp đồng…</div> : contracts.length === 0 ? (
        <div className="contract-empty"><span className="tenant-state-icon"><Icon name="file" size={22} /></span><strong>Chưa có đề nghị thuê nào</strong><p>Khi người thuê chọn một phòng trống và gửi dự thảo, hồ sơ sẽ xuất hiện tại đây.</p></div>
      ) : <div className="contract-list">
        {contracts.map((contract) => {
          const state = statusInfo[contract.status] || statusInfo.pending_owner;
          const isRenewal = Boolean(contract.renewalOf);
          return <article className="contract-card" key={contract._id}>
            <header className="contract-card-head"><div className="contract-card-room"><span className="contract-room-icon"><Icon name="rooms" size={17} /></span><div><small>{isRenewal ? "YÊU CẦU GIA HẠN" : `PHÒNG ${contract.roomSnapshot?.roomNumber || "—"}`}</small><strong>{contract.tenant?.fullName || "Người thuê"}</strong><span>{contract.tenant?.email}</span></div></div><div className="contract-card-state"><span className={`contract-status contract-status-${state.style}`}><i />{state.label}</span><small>Cập nhật {date(contract.updatedAt)}</small></div></header>
            {isRenewal && <div className="renewal-request-highlight"><Icon name="bell" size={15} /><span>Người thuê đề nghị gia hạn hợp đồng hiện tại cho phòng {contract.roomSnapshot?.roomNumber || "—"}. Hãy xem lại ngày bắt đầu, thời hạn và giá thuê mới.</span></div>}
            <div className="contract-card-summary"><div><span>Giá thuê đề xuất</span><strong>{money(contract.terms?.monthlyRent)}<small> / tháng</small></strong></div><div><span>Thời hạn</span><strong>{contract.terms?.durationMonths} tháng</strong></div><div><span>Bắt đầu</span><strong>{date(contract.terms?.startDate)}</strong></div><div><span>Tiền cọc</span><strong>{money(contract.terms?.depositAmount)}</strong></div></div>
            {contract.status === "pending_owner" && <div className="contract-action-bar"><p><Icon name="bell" size={15} /> Người thuê đang chờ bạn xem xét điều khoản.</p><div><button className="button-secondary" type="button" onClick={() => setEditingContract(contract)} disabled={saving}>Thương lượng</button><button className="contract-reject-button" type="button" onClick={() => action(contract, "reject")} disabled={saving}>Từ chối</button><button className="button-primary" type="button" onClick={() => action(contract, "accept")} disabled={saving}><Icon name="check" size={15} />Duyệt đề nghị</button></div></div>}
            {contract.status === "pending_tenant" && <div className="contract-waiting-note"><Icon name="bell" size={15} /> Bạn đã duyệt phiên bản này. Đang chờ người thuê xác nhận.</div>}
            {contract.status === "signed" && <div className="contract-waiting-note contract-signed-note"><Icon name="check" size={15} /> Đã lưu hợp đồng cùng hồ sơ người thuê và gắn phòng này ở trạng thái đang thuê.</div>}
            {contract.status === "rejected" && <div className="contract-closed-note">{isRenewal ? "Yêu cầu gia hạn đã bị từ chối; hợp đồng hiện tại vẫn được giữ nguyên." : "Đề nghị đã bị từ chối; phòng đã được trả lại danh sách phòng trống."}</div>}
            {contract.status === "cancelled" && <div className="contract-closed-note">{isRenewal ? "Yêu cầu gia hạn đã được rút." : "Đề nghị thuê đã được hủy."}</div>}
            <details className="contract-document-details"><summary><Icon name="file" size={15} /> Xem bản thỏa thuận và lịch sử <span>{contract.history?.length || 0} thao tác</span></summary><ContractDocument contract={contract} /></details>
          </article>;
        })}
      </div>}

      <div className="contract-legal-note"><strong>Lưu ý:</strong> Đây là mẫu tham khảo phục vụ đồ án. Bản ghi nhận trong ứng dụng thể hiện phiên bản điều khoản và thao tác tài khoản; khi giao dịch thực tế, hai bên cần rà soát nội dung và chọn phương thức xác nhận phù hợp.</div>
      {editingContract && <ContractComposer contract={editingContract} role="owner" user={user} onClose={() => setEditingContract(null)} onSubmit={submitCounter} saving={saving} />}
    </section>
  );
}
