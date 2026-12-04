import { create } from "zustand";

export const useBillingStore = create((set) => ({
  ownerBills: [],
  tenantBills: [],
  setOwnerBills: (ownerBills) => set({ ownerBills }),
  setTenantBills: (tenantBills) => set({ tenantBills }),
  upsertOwnerBill: (bill) => set((state) => ({
    ownerBills: [bill, ...state.ownerBills.filter((item) => item._id !== bill._id)]
      .sort((left, right) => right.billingMonth.localeCompare(left.billingMonth)),
  })),
  removeOwnerBill: (id) => set((state) => ({ ownerBills: state.ownerBills.filter((bill) => bill._id !== id) })),
  clearBills: () => set({ ownerBills: [], tenantBills: [] }),
}));
