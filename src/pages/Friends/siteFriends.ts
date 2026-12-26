import { getFriends, getFriendsPicture, getInvite, type Friend } from "../../statistics/api";
import type { FriendsApi } from "./FriendsPage";

/** The phone's own share sheet, or a saved file where there is none. */
async function sharePicture(friend: Friend, language: string) {
  const file = new File(
    [await getFriendsPicture(friend.steamId, language)], "nishon.png", { type: "image/png" },
  );
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      // Some browsers forget the click while the picture loads: save it instead.
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const siteFriends: FriendsApi = {
  friends: getFriends,
  invite: getInvite,
  picture: async (friend, language) => {
    await sharePicture(friend, language);
    return false;
  },
  picturesGoToChat: false,
};
