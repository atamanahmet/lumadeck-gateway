import { call, post } from "./request.js";

export const storage = async () => (await call("api/storage")).json();
export const power = (action) => post("api/system", { action });
export const services = async () => (await call("api/services", { signal: AbortSignal.timeout(10000) })).json();
export const command = (name, action) => post(`api/services/${name}/${action}`, {});

export async function pendingRequest() {
  const response = await call("api/admin/request");
  return response.status === 204 ? null : response.json();
}

export const accept = (number, role) => post("api/admin/accept", { number, role });
export const reject = (number) => post("api/admin/reject", { number });
export const devices = async () => (await call("api/admin/devices")).json();
export const removeDevice = (name) => post("api/admin/remove", { name });
