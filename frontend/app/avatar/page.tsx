"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { ChevronDown, Loader2 } from "lucide-react";
import Footer from "../components/Footer";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";
import UserAdBanner from "../components/UserAdBanner";
import AvatarPreview from "../components/AvatarPreview";
import { catalogApi, storage } from "@/lib/api";

interface CatalogItem {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  itemType: string;
  thumbnailUrl: string;
  robloxAssetId: string;
  isAvailable: boolean;
  isFeatured: boolean;
  favoriteCount: number;
}

// An item from GET /catalog/inventory (the user's owned items)
interface OwnedItem {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  itemType: string;
  thumbnailUrl: string;
  robloxAssetId: string;
  // The avatar slot the item is worn in (hat, ears, headphones, back, front, shoulder, waist, accessory_2 = neck, ...),
  // decided by the server with the same rule the equip route uses. The Accessories tabs filter on it.
  slot?: string | null;
}

// A row of avatar_state plus `<slot>_thumbnail` / `<slot>_name` / `<slot>_asset_id` per slot (see lib/avatarSlots.ts).
interface AvatarState {
  skin_color: string | null;
  roblox_user_id: string | null;
  [column: string]: string | null | undefined;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api/v1";

// Preset Roblox BrickColor skin tones — id is saved to avatar_state.skin_color
const SKIN_TONES: { id: string; label: string; hex: string }[] = [
  { id: "1", label: "Yellow", hex: "#F5C842" },
  { id: "1003", label: "Light", hex: "#F5D0C5" },
  { id: "36", label: "Light yellowish orange", hex: "#F3CF9B" },
  { id: "1004", label: "Medium", hex: "#D5A66D" },
  { id: "18", label: "Nougat", hex: "#CC8E69" },
  { id: "1005", label: "Dark", hex: "#A9744F" },
  { id: "1006", label: "Darker", hex: "#7C4B2A" },
  { id: "1007", label: "Darkest", hex: "#4A2C17" },
];

// What each sub-tab shows from the user's inventory. An empty entry means every owned item.
// Sub-tabs without an entry have nothing to show and are not offered.
// `slot` tabs list what goes in one avatar slot (the server's rule, so "Hats" does not include ears or headphones, which
// have their own tabs and their own slots: an avatar can wear a hat, ears, headphones, a back item, a front item, ... together).
const TAB_TO_CATEGORY: Record<string, { category?: string; subcategory?: string; slot?: string }> = {
  "Recently Added": {},
  "Accessories": { category: "Accessories" },
  "Clothing": { category: "Clothing" },
  "Body Parts": { category: "Body" },
  "Characters": { category: "Body", subcategory: "Full Bodies" },
  "Shirts": { category: "Clothing", subcategory: "Classic Shirts" },
  "Pants": { category: "Clothing", subcategory: "Classic Pants" },
  "Hats": { slot: "hat" },
  "Ears": { slot: "ears" },
  "Headphones": { slot: "headphones" },
  "Back": { slot: "back" },
  "Front": { slot: "front" },
  "Shoulder": { slot: "shoulder" },
  "Waist": { slot: "waist" },
  "Neck": { category: "Accessories", subcategory: "Neck" },
  "Hair": { category: "Body", subcategory: "Hair" },
  "Classic Heads": { category: "Body", subcategory: "Classic Heads" },
  "Classic Faces": { category: "Body", subcategory: "Classic Faces" },
  "Full Bodies": { category: "Body", subcategory: "Full Bodies" },
  // Body types (Roblox body-part bundles) are picked from the whole catalog, not from what the user owns: wearing one adds it to
  // the inventory by itself, like any equip. See BODY_TYPE_SUBCATEGORY below.
  "Body Types": { category: "Body", subcategory: "Body Types" },
};

const BODY_TYPE_TAB = "Body Types";
const BODY_TYPE_CATEGORY = "Body";
const BODY_TYPE_SUBCATEGORY = "Body Types";

const ITEMS_PER_PAGE = 24;

const AvatarPage = () => {
  const [searchQuery, setSearchQuery] = useState("");
  // Filters the owned-items grid; separate from the header's searchQuery (players/groups/games).
  const [itemSearch, setItemSearch] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("Recent");
  const [activeSubTab, setActiveSubTab] = useState("Recently Added");
  const [isTabsSticky, setIsTabsSticky] = useState(false);
  const [ownedItems, setOwnedItems] = useState<OwnedItem[]>([]);
  const [inventoryError, setInventoryError] = useState(false);
  const [equippedItems, setEquippedItems] = useState<Set<string>>(new Set());
  const [ownedItemsLoaded, setOwnedItemsLoaded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [avatarState, setAvatarState] = useState<AvatarState | null>(null);
  const [avatarLoading, setAvatarLoading] = useState(true);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [userGender, setUserGender] = useState<string | null>(null);
  const [updatingSkinColor, setUpdatingSkinColor] = useState(false);
  // Bumped after the server confirms an equip/unequip/skin change so the 3D viewer refetches.
  const [viewerRefreshKey, setViewerRefreshKey] = useState(0);
  const [bodyType, setBodyType] = useState(0);
  // The catalog's body types (Body / Body Types), loaded the first time that tab is opened.
  const [bodyTypeItems, setBodyTypeItems] = useState<OwnedItem[]>([]);
  const [bodyTypesLoaded, setBodyTypesLoaded] = useState(false);
  const [bodyTypesError, setBodyTypesError] = useState(false);
  // Face section toggle: 3D "Face Accessories" (default, equippable) vs classic
  // 2D "Classic Faces" (mostly unavailable, shown here despite that).
  const [showClassicFaces, setShowClassicFaces] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);
  const tabsOffsetRef = useRef<number>(0);

  const mainTabs = ["Recent", "Characters", "Clothing", "Accessories", "Head & Body"];

  const subTabs: { [key: string]: string[] } = {
    Recent: ["Recently Added", "Accessories", "Clothing", "Body Parts", "Characters"],
    Characters: ["Full Bodies"],
    Clothing: ["Shirts", "Pants"],
    Accessories: ["Hats", "Ears", "Headphones", "Back", "Front", "Shoulder", "Waist", "Neck"],
    "Head & Body": ["Hair", "Classic Heads", "Classic Faces", BODY_TYPE_TAB],
  };

  const fetchAvatarState = useCallback(async () => {
    const token = storage.getAccessToken();
    if (!token) { setAvatarLoading(false); return; }
    try {
      const res = await fetch(`${API_BASE}/avatar`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success && data.data) {
        const state = data.data.avatarState;
        setAvatarState(state);
        const equipped = new Set<string>(
          data.data.equippedItems.map((i: CatalogItem) => i.id)
        );
        setEquippedItems(equipped);
      }
    } catch (err) {
      console.error("Failed to fetch avatar state:", err);
    } finally {
      setAvatarLoading(false);
    }

    // Fetch gender from profile
    try {
      const token = storage.getAccessToken();
      if (token) {
        const profileRes = await fetch(`${API_BASE}/users/profile`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const profileData = await profileRes.json();
        if (profileData.success && profileData.data?.user?.gender) {
          setUserGender(profileData.data.user.gender);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetchAvatarState();
  }, [fetchAvatarState]);

  useEffect(() => {
    const token = storage.getAccessToken();
    if (!token) return;
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      setCurrentUserId(payload.userId || null);
    } catch {
      // not logged in
    }
  }, []);

  // Load the user's whole inventory once (paginate until exhausted, capped so a runaway inventory can't
  // loop forever). The grid filters this list on the client; any failed request is surfaced with a retry.
  const fetchOwnedItems = useCallback(async () => {
    setOwnedItemsLoaded(false);
    setInventoryError(false);
    try {
      const all: OwnedItem[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const response = await catalogApi.getUserInventory({ page, limit: 100 });
        if (!response.success || !response.data) throw new Error("Inventory request failed");
        const invData = response.data as { items: OwnedItem[]; pagination: { totalPages: number } };
        all.push(...invData.items);
        totalPages = invData.pagination.totalPages;
        page++;
      } while (page <= totalPages && page <= 20);
      setOwnedItems(all);
    } catch (err) {
      console.error("Failed to fetch owned items:", err);
      setInventoryError(true);
    } finally {
      setOwnedItemsLoaded(true);
    }
  }, []);

  useEffect(() => {
    fetchOwnedItems();
  }, [fetchOwnedItems]);

  const fetchBodyTypes = useCallback(async () => {
    setBodyTypesLoaded(false);
    setBodyTypesError(false);
    try {
      const response = await catalogApi.getItems({ category: BODY_TYPE_CATEGORY, subcategory: BODY_TYPE_SUBCATEGORY, limit: 100, sort: "name" });
      if (!response.success || !response.data) throw new Error("Body types request failed");
      setBodyTypeItems(response.data.items);
    } catch (err) {
      console.error("Failed to fetch body types:", err);
      setBodyTypesError(true);
    } finally {
      setBodyTypesLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (activeSubTab === BODY_TYPE_TAB && !bodyTypesLoaded && !bodyTypesError) fetchBodyTypes();
  }, [activeSubTab, bodyTypesLoaded, bodyTypesError, fetchBodyTypes]);

  // Back to the first page whenever the visible list changes
  useEffect(() => {
    setCurrentPage(1);
  }, [activeSubTab, showClassicFaces]);

  const toggleEquip = async (item: OwnedItem) => {
    const token = storage.getAccessToken();
    if (!token) return;

    const isEquipped = equippedItems.has(item.id);

    if (isEquipped) {
      try {
        const res = await fetch(`${API_BASE}/avatar/unequip/${item.id}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (data.success) {
          setEquippedItems(prev => { const next = new Set(prev); next.delete(item.id); return next; });
          setViewerRefreshKey(k => k + 1);
          fetchAvatarState();
        }
      } catch (err) {
        console.error("Failed to unequip:", err);
      }
      return;
    }

    let itemId = item.id;
    const isRobloxItem = /^\d+$/.test(item.id);

    if (isRobloxItem) {
      try {
        const importRes = await fetch(`${API_BASE}/catalog/roblox/import/${item.robloxAssetId || item.id}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        const importData = await importRes.json();
        if (importData.success && importData.data?.id) {
          itemId = importData.data.id;
        } else {
          console.error("Failed to import Roblox item");
          return;
        }
      } catch (err) {
        console.error("Failed to import Roblox item:", err);
        return;
      }
    }

    try {
      const res = await fetch(`${API_BASE}/avatar/equip/${itemId}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setEquippedItems(prev => { const next = new Set(prev); next.add(item.id); return next; });
        setViewerRefreshKey(k => k + 1);
        fetchAvatarState();
      }
    } catch (err) {
      console.error("Failed to equip:", err);
    }
  };

  const handleSelectSkinColor = async (skinColor: string) => {
    const token = storage.getAccessToken();
    if (!token || updatingSkinColor) return;
    setUpdatingSkinColor(true);
    try {
      const res = await fetch(`${API_BASE}/avatar/skin-color`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ skinColor }),
      });
      const data = await res.json();
      if (data.success) {
        setViewerRefreshKey(k => k + 1);
        await fetchAvatarState();
      }
    } catch (err) {
      console.error("Failed to update skin color:", err);
    } finally {
      setUpdatingSkinColor(false);
    }
  };

  useEffect(() => {
    if (tabsRef.current) {
      tabsOffsetRef.current = tabsRef.current.offsetTop;
    }
    const handleScroll = () => {
      if (tabsOffsetRef.current > 0) {
        setIsTabsSticky(window.scrollY > tabsOffsetRef.current - 70);
      }
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const isFemale = userGender === "female";

  // Owned items for the active sub-tab, paginated on the client. Owned items always show (no availability filter).
  const tabFilter = TAB_TO_CATEGORY[activeSubTab];
  const showingBodyTypes = activeSubTab === BODY_TYPE_TAB;
  const equippedBodyType = bodyTypeItems.find((item) => equippedItems.has(item.id));
  const categoryItems = (showingBodyTypes ? bodyTypeItems : ownedItems).filter((item) => {
    if (!tabFilter) return false;
    if (showingBodyTypes) return true;
    // Classic Faces: the toggle switches between 3D face accessories and the classic 2D faces
    if (activeSubTab === "Classic Faces") {
      return item.subcategory === (showClassicFaces ? "Classic Faces" : "Face Accessories");
    }
    // Hair is recognised by its subcategory alone ("Hair", "Hair Accessories", ...), as the equip slot mapping does,
    // so hair stored under Body or Accessories both show here.
    if (activeSubTab === "Hair") return /hair/i.test(item.subcategory || "");
    if (tabFilter.slot) return item.slot === tabFilter.slot;
    return (!tabFilter.category || item.category === tabFilter.category) &&
      (!tabFilter.subcategory || item.subcategory === tabFilter.subcategory);
  });
  const itemSearchTerm = itemSearch.trim().toLowerCase();
  const tabItems = itemSearchTerm
    ? categoryItems.filter((item) => item.name.toLowerCase().includes(itemSearchTerm))
    : categoryItems;
  // The grid shows what the active tab needs: the user's inventory, or (Body Types) the catalog's body types.
  const gridLoaded = showingBodyTypes ? bodyTypesLoaded : ownedItemsLoaded;
  const gridError = showingBodyTypes ? bodyTypesError : inventoryError;
  const retryGrid = showingBodyTypes ? fetchBodyTypes : fetchOwnedItems;
  const inventoryIsEmpty = !showingBodyTypes && ownedItems.length === 0;
  const totalPages = Math.max(1, Math.ceil(tabItems.length / ITEMS_PER_PAGE));
  const pageItems = tabItems.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  return (
    <div className="min-h-screen bg-white dark:bg-black flex flex-col">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <Header searchQuery={searchQuery} setSearchQuery={setSearchQuery} setSidebarOpen={setSidebarOpen} />

      <main className="flex-1 flex justify-center gap-4 px-4 py-6">
        {/* Left Skyscraper Ad */}
        <div className="hidden xl:block flex-shrink-0">
          <UserAdBanner format="160x600" />
        </div>

        <div className="max-w-[1400px] w-full">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-4xl font-bold text-gray-900 dark:text-gray-100">Avatar Editor</h1>
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-600 dark:text-gray-400">Explore the catalog to find more clothes!</span>
              <Link href="/catalog">
                <button className="px-4 py-2 bg-gray-900 dark:bg-gray-100 hover:bg-gray-800 dark:hover:bg-gray-200 text-white dark:text-gray-900 font-semibold rounded transition-colors">
                  Get More
                </button>
              </Link>
            </div>
          </div>

          <div className="flex gap-6">
            {/* Left - Avatar Preview */}
            <div className="w-[300px] flex-shrink-0 sticky top-24 self-start">
              <div className="bg-[#1a1a1a] rounded-lg aspect-[3/4] flex items-end justify-center p-6 relative overflow-hidden">
                {currentUserId ? (
                  <AvatarPreview userId={currentUserId} refreshKey={viewerRefreshKey} variant="editor" className="absolute inset-0 w-full h-full" />
                ) : avatarLoading ? (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
                  </div>
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center">
                    {(
                      <div className="relative" style={{ width: 180, height: 270 }}>
                        <svg width="180" height="270" viewBox="0 0 120 180" fill="none" xmlns="http://www.w3.org/2000/svg">
                          {/* Legs */}
                          <rect x="32" y="108" width="25" height="70" rx="4" fill="#8B4513" />
                          <rect x="63" y="108" width="25" height="70" rx="4" fill="#8B4513" />
                          {/* Body */}
                          <rect x="30" y="55" width="60" height="50" rx="4" fill={isFemale ? "#C4679A" : "#4A90A4"} />
                          <rect x="30" y="65" width="60" height="6" fill={isFemale ? "#D4889B" : "#6BA8BC"} />
                          <rect x="30" y="77" width="60" height="6" fill={isFemale ? "#D4889B" : "#6BA8BC"} />
                          <rect x="30" y="89" width="60" height="6" fill={isFemale ? "#D4889B" : "#6BA8BC"} />
                          {/* Arms */}
                          <rect x="10" y="55" width="18" height="45" rx="4" fill="#F5D0C5" />
                          <rect x="92" y="55" width="18" height="45" rx="4" fill="#F5D0C5" />
                          {/* Head */}
                          <rect x="35" y="2" width="50" height="50" rx="8" fill="#F5D0C5" />
                          {/* Default hair */}
                          {isFemale ? (
                            <>
                              <ellipse cx="60" cy="12" rx="28" ry="18" fill="#8B4513" />
                              <rect x="32" y="10" width="10" height="40" rx="5" fill="#8B4513" />
                              <rect x="78" y="10" width="10" height="40" rx="5" fill="#8B4513" />
                              <ellipse cx="60" cy="3" rx="22" ry="14" fill="#8B4513" />
                            </>
                          ) : (
                            <>
                              <ellipse cx="60" cy="15" rx="30" ry="20" fill="#B85C38" />
                              <ellipse cx="60" cy="5" rx="20" ry="12" fill="#B85C38" />
                              <circle cx="75" cy="8" r="12" fill="#B85C38" />
                            </>
                          )}
                          {/* Default face */}
                          <circle cx="48" cy="30" r="3" fill="#393939" />
                          <circle cx="72" cy="30" r="3" fill="#393939" />
                          <path d="M52 40 Q60 48 68 40" stroke="#393939" strokeWidth="2" fill="none" />
                        </svg>
                      </div>
                    )}
                  </div>
                )}
                {!currentUserId && (
                  <div className="absolute bottom-4 right-4 bg-white dark:bg-[#1a1a1a] px-3 py-1 rounded font-semibold text-sm text-gray-900 dark:text-gray-100 z-20">
                    3D
                  </div>
                )}
              </div>

              {/* Skin Tone */}
              <div className="mt-4 p-4 bg-gray-50 dark:bg-[#1a1a1a] rounded-lg border border-gray-200 dark:border-[#2a2a2a]">
                <span className="text-sm font-medium text-gray-900 dark:text-gray-100 block mb-3">Skin Tone</span>
                <div className="flex gap-2.5">
                  {SKIN_TONES.map((tone) => {
                    const isSelected = (avatarState?.skin_color || "1003") === tone.id; // no colour set = the light default
                    return (
                      <button
                        key={tone.id}
                        onClick={() => handleSelectSkinColor(tone.id)}
                        disabled={updatingSkinColor}
                        title={tone.label}
                        aria-label={tone.label}
                        className={`w-8 h-8 rounded-full transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                          isSelected
                            ? "ring-2 ring-blue-500 ring-offset-2 ring-offset-gray-50 dark:ring-offset-gray-800"
                            : "ring-1 ring-gray-300 dark:ring-gray-600 hover:ring-gray-400 dark:hover:ring-gray-500"
                        }`}
                        style={{ backgroundColor: tone.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="mt-3 text-center">
                <button className="text-sm text-gray-600 dark:text-gray-400 hover:underline">Avatar isn&apos;t loading correctly?</button>
                <Link href="/avatar" className="text-sm text-blue-600 dark:text-blue-400 hover:underline ml-2">Redraw</Link>
              </div>

              {equippedItems.size > 0 && (
                <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-700 rounded-lg">
                  <p className="text-sm text-blue-700 dark:text-blue-400 font-medium">
                    {equippedItems.size} item{equippedItems.size > 1 ? "s" : ""} equipped
                  </p>
                </div>
              )}
            </div>

            {/* Right - Items Grid */}
            <div className="flex-1">
              <div ref={tabsRef} className={`${isTabsSticky ? "fixed top-[70px] left-0 right-0 z-40 bg-white dark:bg-black border-b border-gray-200 dark:border-gray-800 px-4" : ""}`}>
                <div className={`${isTabsSticky ? "max-w-[1400px] mx-auto" : ""} flex gap-6 border-b border-gray-200 dark:border-gray-800`}>
                  {mainTabs.map((tab) => (
                    <button
                      key={tab}
                      onClick={() => {
                        setActiveTab(tab);
                        if (subTabs[tab]) setActiveSubTab(subTabs[tab][0]);
                      }}
                      className={`pb-3 text-sm font-semibold transition-colors relative group ${activeTab === tab ? "text-gray-900 dark:text-gray-100" : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"}`}
                    >
                      {tab}
                      <ChevronDown className={`w-4 h-4 inline ml-1 ${activeTab === tab ? "" : "opacity-50"}`} />
                      {activeTab === tab && <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gray-900 dark:bg-gray-100" />}
                      {activeTab !== tab && <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gray-400 dark:bg-gray-600 opacity-0 group-hover:opacity-100 transition-opacity" />}
                    </button>
                  ))}
                </div>

                {subTabs[activeTab] && (
                  <div className="flex items-center justify-between mt-4">
                    <div className="flex gap-4">
                      {subTabs[activeTab].map((subTab) => (
                        <button
                          key={subTab}
                          onClick={() => setActiveSubTab(subTab)}
                          className={`text-sm transition-colors ${activeSubTab === subTab ? "text-blue-600 dark:text-blue-400 font-semibold" : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"}`}
                        >
                          {subTab}
                        </button>
                      ))}
                    </div>

                    {activeSubTab === "Classic Faces" && (
                      <button
                        onClick={() => setShowClassicFaces((prev) => !prev)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                          showClassicFaces
                            ? "bg-blue-600 border-blue-600 text-white"
                            : "bg-white dark:bg-[#1a1a1a] border-gray-300 dark:border-[#2a2a2a] text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700"
                        }`}
                      >
                        Classic Faces
                      </button>
                    )}
                  </div>
                )}
              </div>

              {isTabsSticky && <div className="h-24"></div>}

              {ownedItemsLoaded && !inventoryError && ownedItems.length > 0 && (
                <input
                  type="text"
                  value={itemSearch}
                  onChange={(e) => {
                    setItemSearch(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search your items"
                  className="mt-4 w-full max-w-xs px-3 py-2 text-sm border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100 placeholder:text-gray-500 dark:placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              )}

              {!gridLoaded ? (
                <div className="flex items-center justify-center py-20">
                  <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                </div>
              ) : gridError ? (
                <div className="flex flex-col items-center justify-center py-20 gap-3">
                  <p className="text-gray-500 dark:text-gray-400 text-sm">{showingBodyTypes ? "Couldn't load the body types." : "Couldn't load your inventory."}</p>
                  <button
                    onClick={retryGrid}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded transition-colors"
                  >
                    Retry
                  </button>
                </div>
              ) : inventoryIsEmpty ? (
                <div className="flex flex-col items-center justify-center py-20 gap-3">
                  <p className="text-gray-500 dark:text-gray-400 text-sm">You don&apos;t own any catalog items yet.</p>
                  <Link
                    href="/catalog"
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded transition-colors"
                  >
                    Visit Catalog
                  </Link>
                </div>
              ) : categoryItems.length > 0 && tabItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20">
                  <p className="text-gray-500 dark:text-gray-400 text-sm">No items match</p>
                </div>
              ) : tabItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20">
                  <p className="text-gray-500 dark:text-gray-400 text-sm">{showingBodyTypes ? "No body types are available yet." : "No owned items in this category."}</p>
                  {!showingBodyTypes && <Link href="/catalog" className="mt-3 text-blue-600 dark:text-blue-400 text-sm hover:underline">Browse Catalog</Link>}
                </div>
              ) : (
                <>
                  {showingBodyTypes && (
                    <p className="mt-4 text-sm text-gray-600 dark:text-gray-400">
                      Pick a body type. Your clothes, hair and accessories stay on. Choose Default to go back to the standard body.
                    </p>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 mt-6">
                    {showingBodyTypes && currentPage === 1 && !itemSearchTerm && (
                      <div
                        onClick={() => equippedBodyType && toggleEquip(equippedBodyType)}
                        className={`rounded-lg overflow-hidden hover:shadow-lg transition-shadow relative ${equippedBodyType ? "cursor-pointer" : ""}`}
                      >
                        {!equippedBodyType && (
                          <div className="absolute top-2 right-2 w-6 h-6 bg-white dark:bg-[#242424] rounded flex items-center justify-center z-10 border border-gray-300 dark:border-[#2a2a2a]">
                            <svg className="w-4 h-4 text-gray-900 dark:text-gray-100" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                          </div>
                        )}
                        <div className={`aspect-square rounded-lg overflow-hidden border-2 transition-colors flex items-center justify-center ${!equippedBodyType ? "border-blue-500" : "border-gray-200 dark:border-[#2a2a2a]"} bg-gray-100 dark:bg-[#1a1a1a]`}>
                          <span className="text-sm font-semibold text-gray-500 dark:text-gray-400">Default</span>
                        </div>
                        <div className="pt-2">
                          <p className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">Default body</p>
                          <p className="text-[10px] text-gray-500 dark:text-gray-400">{BODY_TYPE_SUBCATEGORY}</p>
                        </div>
                      </div>
                    )}
                    {pageItems.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => toggleEquip(item)}
                        className="rounded-lg overflow-hidden hover:shadow-lg transition-shadow cursor-pointer relative"
                      >
                        {equippedItems.has(item.id) && (
                          <div className="absolute top-2 right-2 w-6 h-6 bg-white dark:bg-[#242424] rounded flex items-center justify-center z-10 border border-gray-300 dark:border-[#2a2a2a]">
                            <svg className="w-4 h-4 text-gray-900 dark:text-gray-100" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                          </div>
                        )}
                        <div className={`aspect-square rounded-lg overflow-hidden border-2 transition-colors ${equippedItems.has(item.id) ? "border-blue-500" : "border-gray-200 dark:border-[#2a2a2a]"} bg-gray-100 dark:bg-[#1a1a1a]`}>
                          {item.thumbnailUrl ? (
                            <img src={item.thumbnailUrl} alt={item.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-gray-400">
                              <span className="text-3xl">🎨</span>
                            </div>
                          )}
                        </div>
                        <div className="pt-2">
                          <p className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">{item.name}</p>
                          <p className="text-[10px] text-gray-500 dark:text-gray-400">{item.subcategory || item.category}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {totalPages > 1 && (
                    <div className="flex items-center justify-center gap-2 mt-8">
                      <button onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage <= 1} className="px-4 py-2 bg-white dark:bg-[#1a1a1a] border border-gray-300 dark:border-[#2a2a2a] rounded text-sm disabled:opacity-50">Previous</button>
                      <span className="text-sm text-gray-600 dark:text-gray-400">Page {currentPage} of {totalPages}</span>
                      <button onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage >= totalPages} className="px-4 py-2 bg-white dark:bg-[#1a1a1a] border border-gray-300 dark:border-[#2a2a2a] rounded text-sm disabled:opacity-50">Next</button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Right Skyscraper Ad */}
        <div className="hidden xl:block flex-shrink-0">
          <UserAdBanner format="160x600" />
        </div>
      </main>

      <Footer />
    </div>
  );
};

export default AvatarPage;
