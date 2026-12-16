import PostalMime from "postal-mime";
import * as msg from "@kenjiuno/msgreader";
const MsgReader = msg.default && msg.default.default ? msg.default.default : (msg.default || msg.MsgReader);
window.OpsFlowMailParsers = { PostalMime, MsgReader };
