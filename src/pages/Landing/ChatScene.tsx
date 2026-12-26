import { Check } from "lucide-react";
import SampleVideo from "../../components/clips/SampleVideo";
import type { SampleLanguage } from "../../components/clips/samplePicture";
import { useSampleReel } from "../../components/clips/useSampleReel";
import type { LandingCopy } from "./landingCopy";

/** The chat with our bot, from the end of a match to a friend's answer. */
function ChatScene({ copy, language }: { copy: LandingCopy; language: SampleLanguage }) {
  const reel = useSampleReel(1);
  const words = reel.clip?.[language];
  return (
    <div className="chat" data-move="">
      <div className="chat-host">
        <img src="/qoplon-wave.svg" alt="" width={215} height={188} loading="lazy" />
      </div>
      <div className="chat-window">
        <div className="chat-top" aria-hidden="true">
          <img src="/favicon.svg" alt="" width={38} height={38} />
          <div><strong>Nishon</strong><span>{copy.chatBot}</span></div>
        </div>
        <div className="chat-room">
          <div className="chat-note" aria-hidden="true">
            <strong>{copy.chatFound}</strong>
            <ul>
              {copy.chatSteps.map((step) => (
                <li key={step}><Check size={15} />{step}</li>
              ))}
            </ul>
          </div>
          <div className="chat-typing" aria-hidden="true"><i /><i /><i /></div>
          <div className="chat-clip">
            <div className="chat-bubble grade-milspec" aria-hidden="true">
              <SampleVideo key={language} language={language} label="" reel={reel} inView />
              <strong>{words?.title ?? "\u00a0"}</strong>
              <span>{words ? `${words.place}. ${words.detail}` : "\u00a0"}</span>
            </div>
            <a className="chat-button" href="#dashboard/clips">{copy.botButton}</a>
          </div>
          <p className="chat-shared" aria-hidden="true">{copy.chatShared}</p>
          <p className="chat-mine" aria-hidden="true">{copy.chatMine}</p>
          <p className="chat-friend" aria-hidden="true">
            <b>{copy.chatFriendName}</b>{copy.chatFriend}
          </p>
        </div>
      </div>
    </div>
  );
}

export default ChatScene;
