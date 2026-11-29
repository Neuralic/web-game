"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ChevronRight, Plus, Loader2, ImagePlus, X } from "lucide-react";
import Footer from "../components/Footer";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import VerifiedBadge from "../components/VerifiedBadge";
import ProtectedRoute from "../components/ProtectedRoute";
import UserAvatar from "../components/UserAvatar";
import { usersApi, friendsApi, feedApi, uploadApi, storage } from "@/lib/api";
import { useRealtime } from "@/contexts/RealtimeContext";
import { resolvePresence } from "@/hooks/useUserPresence";
import PlayButton from "../components/PlayButton";
import PresenceBadge from "../components/PresenceBadge";
import UserAdBanner from "../components/UserAdBanner";
import AnnouncementBanner from "../components/AnnouncementBanner";
import OptimizedImage from "../components/OptimizedImage";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1";

// Same card as the Games page (app/games/page.tsx GameCard)
const GameCard = ({ game }: { game: any }) => (
  <div className="group cursor-pointer flex-shrink-0 w-[260px]">
    <Link href={`/games/${game.id}`} className="block">
      <div className="rounded-lg overflow-hidden bg-gray-200 dark:bg-[#242424] aspect-video mb-1.5 relative">
        {game.thumbnailUrl ? (
          <OptimizedImage src={game.thumbnailUrl} alt={game.title} responsive sizes="260px" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200" />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-500 to-purple-600">
            <span className="text-white font-bold text-2xl">AB</span>
          </div>
        )}
      </div>
      <h3 className="font-bold text-sm text-gray-900 dark:text-gray-100 line-clamp-1">{game.title}</h3>
      <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400 mt-0.5 mb-2">
        <span className="flex items-center gap-1">👥 {game.currentPlayers?.toLocaleString() || 0} playing</span>
      </div>
    </Link>

    <PlayButton game={game} />
  </div>
);

const HomePage = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [showLeftAd, setShowLeftAd] = useState(true);
  const [showRightAd, setShowRightAd] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [friends, setFriends] = useState<any[]>([]);
  const [feedPosts, setFeedPosts] = useState<any[]>([]);
  const [feedPostText, setFeedPostText] = useState("");
  const [feedPostImage, setFeedPostImage] = useState<File | null>(null);
  const [feedPostImagePreview, setFeedPostImagePreview] = useState<string | null>(null);
  const [postingFeed, setPostingFeed] = useState(false);
  const [favoriteGames, setFavoriteGames] = useState<any[]>([]);
  const [loadingFavorites, setLoadingFavorites] = useState(true);
  const [recentlyPlayed, setRecentlyPlayed] = useState<any[]>([]);
  const [loadingRecentlyPlayed, setLoadingRecentlyPlayed] = useState(true);
  const { presenceMap } = useRealtime();


  useEffect(() => {
    const fetchData = async () => {
      // A visitor who is not logged in is about to be sent to /login by ProtectedRoute: do not spend three requests (the feed alone
      // took ~2 s) on a page they will never see.
      if (!storage.getAccessToken()) return;
      try {
        const [userResponse, friendsResponse, feedResponse] = await Promise.all([
          usersApi.getCurrentUser(),
          friendsApi.getFriends(),
          feedApi.getPosts(20, 0),
        ]);

        if (userResponse.success && userResponse.data) {
          setUser(userResponse.data.user);
        }

        if (friendsResponse.success && friendsResponse.data) {
          const realFriends = (friendsResponse.data.friends || []).map((friend: any) => ({
            id: friend.id,
            name: friend.display_name || friend.username,
            username: friend.username,
          }));
          setFriends(realFriends);
        }

        if (feedResponse.success && feedResponse.data) {
          setFeedPosts((feedResponse.data as any).posts || []);
        }
      } catch (error) {
        console.error("Error fetching data:", error);
      }
    };
    fetchData();
  }, []);

  useEffect(() => {
    const fetchFavoriteGames = async () => {
      if (!user?.id) return;
      setLoadingFavorites(true);
      try {
        const res = await fetch(`${API_BASE}/games/favorites/${user.id}`);
        const data = await res.json();
        if (data.success && data.data?.games) {
          setFavoriteGames(data.data.games);
        }
      } catch (error) {
        console.error("Error fetching favorite games:", error);
      } finally {
        setLoadingFavorites(false);
      }
    };

    fetchFavoriteGames();
  }, [user?.id]);

  useEffect(() => {
    const fetchRecentlyPlayed = async () => {
      if (!user?.id) return;
      setLoadingRecentlyPlayed(true);
      try {
        const res = await fetch(`${API_BASE}/games/recently-played/${user.id}`);
        const data = await res.json();
        if (data.success && data.data?.games) {
          setRecentlyPlayed(data.data.games);
        }
      } catch (error) {
        console.error("Error fetching recently played games:", error);
      } finally {
        setLoadingRecentlyPlayed(false);
      }
    };

    fetchRecentlyPlayed();
  }, [user?.id]);

  const handleFeedImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { alert("Image must be under 5MB"); return; }
    setFeedPostImage(file);
    setFeedPostImagePreview(URL.createObjectURL(file));
  };

  const handleRemoveFeedImage = () => {
    setFeedPostImage(null);
    if (feedPostImagePreview) URL.revokeObjectURL(feedPostImagePreview);
    setFeedPostImagePreview(null);
  };

  const handleFeedPost = async () => {
    if (!feedPostText.trim() && !feedPostImage) return;
    setPostingFeed(true);
    try {
      let imageUrl: string | undefined;
      if (feedPostImage) {
        const uploadResponse = await uploadApi.uploadImage(feedPostImage, 'feed-post');
        if (uploadResponse.success && uploadResponse.data) {
          imageUrl = (uploadResponse.data as { url: string }).url;
        } else {
          alert("Failed to upload image."); setPostingFeed(false); return;
        }
      }
      const response = await feedApi.createPost({ content: feedPostText.trim() || undefined, imageUrl });
      if (response.success && response.data) {
        setFeedPosts([(response.data as any).post, ...feedPosts]);
        setFeedPostText("");
        handleRemoveFeedImage();
      }
    } catch (error) {
      console.error("Error posting to feed:", error);
      alert("Failed to post. Please try again.");
    } finally {
      setPostingFeed(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!confirm("Are you sure you want to delete this post?")) return;
    const res = await feedApi.deletePost(postId);
    if (res.success) {
      setFeedPosts(feedPosts.filter((p: any) => p.id !== postId));
    }
  };

  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-white dark:bg-black">
        <AnnouncementBanner />
        <Header
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          setSidebarOpen={setSidebarOpen}
        />

        <div className="flex justify-center gap-4 px-4 py-8">
          {/* Left Skyscraper Ad */}
          {showLeftAd && (
            <div className="hidden xl:block flex-shrink-0">
              <UserAdBanner format="160x600" />
            </div>
          )}

          {/* Center Content */}
          <main className="max-w-7xl w-full">
            {/* User Greeting Section */}
            <section className="mb-8">
              <div className="flex items-center gap-4">
                <Link href={`/profile/${user?.username}`}>
                  <UserAvatar
                    userId={user?.id || ""}
                    username={user?.display_name || user?.username}
                    size={120}
                    headshot
                    className="border-2 border-gray-200 dark:border-[#2a2a2a] cursor-pointer hover:opacity-90 transition-opacity"
                  />
                </Link>
                <div>
                  <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                    Hello, {user?.display_name || user?.username || "User"}!
                    {user?.is_verified && <VerifiedBadge size="md" />}
                  </h1>
                </div>
              </div>
            </section>

            {/* Friends Section */}
            <section className="mb-12">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                  Friends ({friends.length})
                </h2>
                <Link href="/connect" className="inline-flex items-center gap-1 px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-full transition-colors">
                  See All <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-4">
                <Link href="/connect" className="flex flex-col items-center gap-2 cursor-pointer hover:opacity-80">
                  <div className="w-20 h-20 rounded-full bg-gray-200 dark:bg-[#242424] flex items-center justify-center border-2 border-gray-300 dark:border-[#2a2a2a]">
                    <Plus className="w-8 h-8 text-gray-600 dark:text-gray-400" />
                  </div>
                  <p className="text-xs font-semibold text-gray-900 dark:text-gray-100">Add Friend</p>
                </Link>

                {friends.map((friend) => {
                  const presence = resolvePresence(presenceMap, friend.id);

                  return (
                    <Link
                      key={friend.id}
                      href={`/profile/${friend.username}`}
                      className="flex flex-col items-center gap-2 cursor-pointer hover:opacity-80"
                    >
                      <div className="relative">
                        <UserAvatar userId={friend.id} username={friend.name} size={80} headshot />
                        <PresenceBadge
                          status={presence.presenceStatus}
                          size={22}
                          gameId={presence.currentGameId}
                          gameTitle={presence.currentGame}
                          title={presence.presenceStatus === "online" ? "Online" : undefined}
                        />
                      </div>
                      <p className="text-xs font-semibold text-gray-900 dark:text-gray-100">{friend.name}</p>
                    </Link>
                  );
                })}
              </div>
            </section>

            {/* Recently Played Section */}
            <section className="mb-10">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                  <span aria-hidden="true">🎮</span>
                  Recently Played
                </h2>
                <Link href="/continue" className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-full transition-colors">See All</Link>
              </div>
              {loadingRecentlyPlayed ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                </div>
              ) : recentlyPlayed.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400 py-6 text-center">No recently played games yet.</p>
              ) : (
                <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
                  {recentlyPlayed.slice(0, 4).map((game) => (
                    <GameCard key={game.id} game={game} />
                  ))}
                </div>
              )}
            </section>

            {/* My Favorites Section */}
            <section className="mb-10">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                  <span aria-hidden="true">⭐</span>
                  My Favorite Games
                </h2>
                <Link href="/favorites" className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-full transition-colors">See All</Link>
              </div>
              {loadingFavorites ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                </div>
              ) : favoriteGames.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400 py-6 text-center">No favorite games yet.</p>
              ) : (
                <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
                  {favoriteGames.slice(0, 4).map((game) => (
                    <GameCard key={game.id} game={game} />
                  ))}
                </div>
              )}
            </section>

            {/* My Feed Section */}
            <section className="mb-12">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-6">My Feed</h2>

              {/* Post Composer */}
              <div className="mb-6 bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-[#2a2a2a] rounded-lg p-4">
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-2">What&apos;s happening today?</p>
                <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100 mb-3">FEED</h3>
                <div className="flex gap-2">
                  <textarea
                    value={feedPostText}
                    onChange={(e) => setFeedPostText(e.target.value)}
                    placeholder="What's on your mind?"
                    rows={3}
                    className="flex-1 px-3 py-2 text-sm border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100 placeholder:text-gray-500 dark:placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                  />
                  <div className="flex flex-col gap-1 justify-end">
                    <label className="p-2 hover:bg-gray-100 dark:hover:bg-gray-600 rounded-lg cursor-pointer transition-colors" title="Attach image">
                      <ImagePlus className="w-5 h-5 text-gray-500 dark:text-gray-400" />
                      <input type="file" accept="image/*" onChange={handleFeedImageSelect} className="hidden" />
                    </label>
                    <button
                      onClick={handleFeedPost}
                      disabled={(!feedPostText.trim() && !feedPostImage) || postingFeed}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {postingFeed ? "..." : "Post"}
                    </button>
                  </div>
                </div>
                {feedPostImagePreview && (
                  <div className="mt-2 relative inline-block">
                    <img src={feedPostImagePreview} alt="Preview" className="max-h-24 rounded-lg border border-gray-300 dark:border-[#2a2a2a]" />
                    <button onClick={handleRemoveFeedImage} className="absolute -top-2 -right-2 p-0.5 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Feed Posts */}
              {feedPosts.length > 0 ? (
                <div className="space-y-4">
                  {feedPosts.map((post: any) => (
                    <div key={post.id} className="bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-[#2a2a2a] rounded-lg p-4">
                      <div className="flex gap-3">
                        <UserAvatar userId={post.author_id} username={post.author_display_name || post.author_username} size={40} headshot />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Link href={`/profile/${post.author_username}`} className="text-sm font-semibold text-gray-900 dark:text-gray-100 hover:underline">
                              {post.author_display_name || post.author_username}
                            </Link>
                            {post.author_is_verified && <VerifiedBadge size="sm" />}
                            <span className="text-xs text-gray-500 dark:text-gray-400">
                              {(() => {
                                const diff = Date.now() - new Date(post.created_at).getTime();
                                const mins = Math.floor(diff / 60000);
                                if (mins < 1) return "just now";
                                if (mins < 60) return `${mins} minutes ago`;
                                const hrs = Math.floor(mins / 60);
                                if (hrs < 24) return `${hrs} hours ago`;
                                const days = Math.floor(hrs / 24);
                                return `${days} days ago`;
                              })()}
                            </span>
                          </div>
                          {post.content && (
                            <p className="text-sm text-gray-900 dark:text-gray-100 mt-1.5 whitespace-pre-wrap break-words">{post.content}</p>
                          )}
                        </div>
                      </div>

                      {post.image_url && (
                        <div className="mt-3 rounded-lg overflow-hidden border border-gray-200 dark:border-[#2a2a2a]">
                          <img src={post.image_url} alt="Post image" className="max-w-full max-h-96 object-contain" />
                        </div>
                      )}

                      <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100 dark:border-[#2a2a2a]">
                        <div className="flex items-center gap-4">
                          <button
                            onClick={async () => {
                              const res = await feedApi.toggleLike(post.id);
                              if (res.success) {
                                setFeedPosts(feedPosts.map((p: any) =>
                                  p.id === post.id
                                    ? { ...p, likes: (res.data as any)?.liked ? p.likes + 1 : Math.max(0, p.likes - 1), liked_by_me: (res.data as any)?.liked }
                                    : p
                                ));
                              }
                            }}
                            className={`flex items-center gap-1 text-xs font-medium transition-colors ${post.liked_by_me ? 'text-red-500' : 'text-gray-500 dark:text-gray-400 hover:text-red-500'}`}
                          >
                            ♥ {post.likes || 0}
                          </button>
                          <span className="text-xs text-gray-500 dark:text-gray-400">
                            💬 {post.comment_count || 0}
                          </span>
                        </div>
                        {(post.author_id === user?.id || user?.is_admin) && (
                          <button onClick={() => handleDeletePost(post.id)} className="text-xs text-red-500 hover:text-red-600 font-medium transition-colors">
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                  <p className="text-sm">No posts yet. Be the first to share something!</p>
                </div>
              )}
            </section>
          </main>

          {/* Right Skyscraper Ad */}
          {showRightAd && (
            <div className="hidden xl:block flex-shrink-0">
              <UserAdBanner format="160x600" />
            </div>
          )}
        </div>

        <Footer />
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      </div>
    </ProtectedRoute>
  );
};

export default HomePage;
