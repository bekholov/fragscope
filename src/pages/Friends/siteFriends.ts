import { getFriends, getFriendsPicture, getInvite } from "../../statistics/api";
import { sharePicture } from "../../statistics/sharePicture";
import type { FriendsApi } from "./FriendsPage";

export const siteFriends: FriendsApi = {
  friends: getFriends,
  invite: getInvite,
  picture: async (friend, language) => {
    await sharePicture(await getFriendsPicture(friend.steamId, language));
    return false;
  },
  picturesGoToChat: false,
};
