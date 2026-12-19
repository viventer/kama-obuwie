import "server-only";

// Returns from the store. Functions for a guest or a webhook take no actor and say so; never export them from a
// "use server" file.
export { openLink, openOrder, requestLink } from "./access";
// Allegro returns, unchanged by F8.
export {
  createReturnForm,
  getRefundDocumentLink,
  recordTransferRefund,
  refundAllegroPayment,
} from "./allegroReturns";
export { holdReturn, rejectReturn } from "./decision";
export { isReturnFormOpen, limitFormUse } from "./form-guard";
export { runReturnsJob } from "./maintenance";
export {
  approveReturn,
  checkRefund,
  confirmRefund,
  confirmStockChecked,
  confirmTransferRefund,
  getReturnDocumentLink,
  retryRefund,
  retryStep,
  settleRefund,
} from "./refund";
export { refreshParcels, sendNewCode } from "./shipment";
export { submitReturn } from "./submit";
