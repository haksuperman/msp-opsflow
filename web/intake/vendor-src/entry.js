import PostalMime from "postal-mime";
import * as msg from "@kenjiuno/msgreader";
// 순서를 바꾸지 않는다: 이 라이브러리가 앞에 오면 묶음의 첫 줄이 일찍 끊겨 민감 정보 검사 표시가 GUID 줄에 닿지 않는다.
import { decompressRTF } from "@kenjiuno/decompressrtf";
const MsgReader = msg.default && msg.default.default ? msg.default.default : (msg.default || msg.MsgReader);
window.OpsFlowMailParsers = { PostalMime, MsgReader, decompressRTF };
