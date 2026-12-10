import { Icon } from "@/components/icon";
import { REPO } from "@/lib/data";
import { AGENT_START } from "@/lib/agent-docs";
import { AgentStart } from "./agent-start";

/* The Mac app ships as a disk image on the latest GitHub release, built by mac/build.sh --dmg. */
export const MAC_DOWNLOAD = `${REPO}/releases/latest/download/Redline.dmg`;

/** The two ways in under the hero's input: the Mac app, and a prompt that has a coding agent set redline up. */
export function GetStarted() {
  return (
    <div className="get">
      <div className="get-btns">
        <a className="btn primary" href={MAC_DOWNLOAD}>
          <Icon name="c-mac" className="cicon" />
          Download for Mac
        </a>
        <AgentStart prompt={AGENT_START} />
      </div>
      <span className="mac-req">The Mac app needs macOS 14 Sonoma or later, on Apple silicon or Intel</span>
    </div>
  );
}
