// Domain rules shared by the backend and the web app. Pure TypeScript: no
// backend, React or other workspace imports (test/conformance/policy.ts).

export {
  type ItemStatus,
  itemStatuses,
  itemStatusIds,
  itemTitleMaxLength,
  parseItemTitle,
} from "./items";
