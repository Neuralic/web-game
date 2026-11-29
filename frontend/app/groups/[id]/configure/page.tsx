"use client";

import { useState, useMemo, useEffect } from "react";
import { useSearchParams, useParams, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  X,
  Menu,
  Search,
  Bell,
  Settings,
  TrendingUp,
  BarChart3,
  MoreHorizontal,
} from "lucide-react";
import Footer from "../../../components/Footer";
import Sidebar from "../../../components/Sidebar";
import Header from "../../../components/Header";
import UserAvatar from "../../../components/UserAvatar";

import { groupsApi, uploadApi, storage } from "@/lib/api";
import ConfirmModal from "@/components/modals/ConfirmModal";
import SuccessModal from "@/components/modals/SuccessModal";
import { Loader2 } from "lucide-react";

// Toggle Switch Component
const ToggleSwitch = ({
  enabled,
  onChange,
}: {
  enabled: boolean;
  onChange: (val: boolean) => void;
}) => {
  return (
    <button
      onClick={() => onChange(!enabled)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${enabled ? "bg-blue-600" : "bg-gray-300 dark:bg-gray-600"
        }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${enabled ? "translate-x-6" : "translate-x-1"
          }`}
      />
    </button>
  );
};

const ConfigureGroupPage = () => {
  const searchParams = useSearchParams();
  const params = useParams();
  const router = useRouter();
  const groupId = params.id as string;

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  // Decode current user ID from JWT token
  useEffect(() => {
    const token = storage.getAccessToken();
    if (!token) return;
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      setCurrentUserId(payload.userId || null);
    } catch {
      // not logged in
    }
  }, []);

  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Loading states
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Group data
  const [groupData, setGroupData] = useState<any>(null);
  const [groupUuid, setGroupUuid] = useState<string | null>(null);

  // Modal states
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState({
    title: "",
    message: "",
  });

  // Settings states
  const [manualApproval, setManualApproval] = useState(false);
  const [accountAge, setAccountAge] = useState<
    "none" | "1day" | "3days" | "7days" | "30days" | "90days"
  >("none");


  // Social Links states
  const [discord, setDiscord] = useState("");
  const [twitter, setTwitter] = useState("");
  const [youtube, setYoutube] = useState("");
  const [twitch, setTwitch] = useState("");
  const [facebook, setFacebook] = useState("");
  const [instagram, setInstagram] = useState("");
  const [tiktok, setTiktok] = useState("");
  const [website, setWebsite] = useState("");
  // Social Links title states
  const [discordTitle, setDiscordTitle] = useState("");
  const [twitterTitle, setTwitterTitle] = useState("");
  const [youtubeTitle, setYoutubeTitle] = useState("");
  const [twitchTitle, setTwitchTitle] = useState("");
  const [facebookTitle, setFacebookTitle] = useState("");
  const [instagramTitle, setInstagramTitle] = useState("");
  const [tiktokTitle, setTiktokTitle] = useState("");
  const [websiteTitle, setWebsiteTitle] = useState("");

  // Members states
  const [membersTab, setMembersTab] = useState<"members" | "requests" | "banned">("members");
  const [bannedUsers, setBannedUsers] = useState<any[]>([]);
  const [loadingBannedUsers, setLoadingBannedUsers] = useState(false);
  const [bannedSearch, setBannedSearch] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [memberRoleFilter, setMemberRoleFilter] = useState("All");
  const [members, setMembers] = useState<any[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [openMemberMenu, setOpenMemberMenu] = useState<string | null>(null);
  const [joinRequests, setJoinRequests] = useState<any[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  // Role assignment confirmation modal states
  const [showRoleConfirmModal, setShowRoleConfirmModal] = useState(false);
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    memberId: string;
    memberName: string;
    newRoleId: string;
    newRoleName: string;
  } | null>(null);
  const [assigningRole, setAssigningRole] = useState(false);

  // Alliance states
  const [allianceSearch, setAllianceSearch] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [alliances, setAlliances] = useState<any[]>([]);
  const [allianceRequests, setAllianceRequests] = useState<any[]>([]);
  const [loadingAlliances, setLoadingAlliances] = useState(false);
  const [alliancesTab, setAlliancesTab] = useState<"allies" | "requests">("allies");

  // Roles states
  const [roles, setRoles] = useState<any[]>([]);
  const [loadingRoles, setLoadingRoles] = useState(false);
  const [selectedRole, setSelectedRole] = useState<any | null>(null);
  const [isCreatingRole, setIsCreatingRole] = useState(false);
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [roleRank, setRoleRank] = useState<number | "">("");
  const [showDeleteRoleModal, setShowDeleteRoleModal] = useState(false);
  const [deletingRole, setDeletingRole] = useState(false);
  const [rolePermissions, setRolePermissions] = useState({
    postWall: true,
    deleteWallPosts: false,
    postShout: false,
    manageMembers: false,
    deleteMembers: false,
    banMembers: false,
    spendGroupFunds: false,
    advertiseGroup: false,
    manageAds: false,
    manageAlliances: false,
    manageRoles: false,
    manageStore: false,
    manageGames: false,
  });

  // Initialize activeSection from URL params if available
  const getInitialSection = () => {
    const section = searchParams.get("section");
    const sections = [
      "Information",
      "Settings",
      "Social Links",
      "Members",
      "Roles",
      "Alliances",
      "Advertise Group",
      "Audit Logs",
    ];
    return section && sections.includes(section) ? section : "Information";
  };

  const [activeSection, setActiveSection] = useState(getInitialSection);
  const [groupName, setGroupName] = useState("");
  const [groupDescription, setGroupDescription] = useState("");
  const [iconUrl, setIconUrl] = useState("");
  const [coverPhotoUrl, setCoverPhotoUrl] = useState("");
  const [joinSetting, setJoinSetting] = useState("open");
  const [emblemPreview, setEmblemPreview] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [shoutTitle, setShoutTitle] = useState("");
  const [shoutContent, setShoutContent] = useState("");

  // Payouts states
  const [groupBalance, setGroupBalance] = useState<number | null>(null);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [payoutHistory, setPayoutHistory] = useState<any[]>([]);
  const [loadingPayoutHistory, setLoadingPayoutHistory] = useState(false);
  const [payoutMemberId, setPayoutMemberId] = useState("");
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutSearch, setPayoutSearch] = useState("");
  const [sendingPayout, setSendingPayout] = useState(false);
  const [payoutError, setPayoutError] = useState<string | null>(null);

  // Advertise Group states
  const [adTab, setAdTab] = useState<"create" | "manage">("create");
  const [adFormat, setAdFormat] = useState<
    "banner" | "skyscraper" | "rectangle"
  >("banner");
  const [adName, setAdName] = useState("");
  const [adImage, setAdImage] = useState<string | null>(null);
  const [maxBid, setMaxBid] = useState("0.10");
  const [adSetName, setAdSetName] = useState("");
  const [adDuration, setAdDuration] = useState("24");

  // Audit Logs states
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loadingAuditLogs, setLoadingAuditLogs] = useState(false);
  const [auditLogsOffset, setAuditLogsOffset] = useState(0);
  const [auditLogsTotal, setAuditLogsTotal] = useState(0);
  const [auditLogsError, setAuditLogsError] = useState(false);
  const [auditSearch, setAuditSearch] = useState("");
  const [auditFilter, setAuditFilter] = useState("All");

  const sections = useMemo(
    () => [
      { name: "Information", hasNew: false },
      { name: "Settings", hasNew: false },
      { name: "Social Links", hasNew: false },
      { name: "Members", hasNew: false },
      { name: "Roles", hasNew: false },
      { name: "Alliances", hasNew: false },
      { name: "Group Payouts", hasNew: false },
      { name: "Advertise Group", hasNew: false },
      { name: "Audit Logs", hasNew: false },
    ],
    [],
  );

  // Fetch group data
  useEffect(() => {
    const fetchGroupData = async () => {
      if (!groupId) return;
      setLoading(true);
      try {
        const response = await groupsApi.getGroupById(groupId);
        if (response.success && response.data) {
          const group = response.data.group as any;
          setGroupData(group);
          setGroupUuid(group.id);
          setGroupName(group.name || "");
          setGroupDescription(group.description || "");
          setIconUrl(group.icon_url || "");
          setCoverPhotoUrl(group.cover_photo_url || "");
          setJoinSetting(group.join_setting || "open");
          setEmblemPreview(group.icon_url || null);
          setCoverPreview(group.cover_photo_url || null);

          const uuid = group.id;

          // Fetch group settings
          const settingsResponse = await groupsApi.getGroupSettings(uuid);
          if (settingsResponse.success && settingsResponse.data) {
            const settings = settingsResponse.data.settings as any;
            const manualApprovalValue = settings.manual_approval || false;
            setManualApproval(manualApprovalValue);
            setAccountAge(settings.account_age_requirement || "none");

            // Sync joinSetting with manual approval
            if (manualApprovalValue && group.join_setting === "open") {
              setJoinSetting("approval");
            }
          }

          // Fetch social links
          const socialResponse = await groupsApi.getGroupSocialLinks(uuid);
          if (socialResponse.success && socialResponse.data) {
            const links = socialResponse.data.socialLinks as any;
            setDiscord(links.discord || "");
            setTwitter(links.twitter || "");
            setYoutube(links.youtube || "");
            setTwitch(links.twitch || "");
            setFacebook(links.facebook || "");
            setInstagram(links.instagram || "");
            setTiktok(links.tiktok || "");
            setWebsite(links.website || "");
            setDiscordTitle(links.discord_title || "");
            setTwitterTitle(links.twitter_title || "");
            setYoutubeTitle(links.youtube_title || "");
            setTwitchTitle(links.twitch_title || "");
            setFacebookTitle(links.facebook_title || "");
            setInstagramTitle(links.instagram_title || "");
            setTiktokTitle(links.tiktok_title || "");
            setWebsiteTitle(links.website_title || "");
          }

          // Fetch members
          const membersResponse = await groupsApi.getGroupMembers(uuid);
          if (membersResponse.success && membersResponse.data) {
            setMembers((membersResponse.data.members as any[]) || []);
          }

          // Fetch join requests
          const joinRequestsResponse = await groupsApi.getJoinRequests(uuid);
          if (joinRequestsResponse.success && joinRequestsResponse.data) {
            setJoinRequests((joinRequestsResponse.data.requests as any[]) || []);
          }

          // Fetch roles for members section
          const rolesResponse = await groupsApi.getGroupRoles(uuid);
          if (rolesResponse.success && rolesResponse.data) {
            setRoles((rolesResponse.data.roles as any[]) || []);
          }

          // Fetch alliances
          const alliancesResponse = await groupsApi.getGroupAlliances(uuid);
          if (alliancesResponse.success && alliancesResponse.data) {
            setAlliances((alliancesResponse.data.alliances as any[]) || []);
          }

          // Fetch alliance requests
          const allianceRequestsResponse = await groupsApi.getAllianceRequests(uuid);
          if (allianceRequestsResponse.success && allianceRequestsResponse.data) {
            setAllianceRequests((allianceRequestsResponse.data.requests as any[]) || []);
          }

          // Fetch group balance for header display
          const balanceResponse = await groupsApi.getGroupBalance(uuid);
          if (balanceResponse.success && balanceResponse.data) {
            setGroupBalance(balanceResponse.data.groupBalance);
          }
        }
      } catch (error) {
        console.error("Error fetching group data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchGroupData();
  }, [groupId]);

  const fetchMembers = async () => {
    if (!groupUuid) return;

    setLoadingMembers(true);
    try {
      const response = await groupsApi.getGroupMembers(groupUuid);
      if (response.success && response.data) {
        setMembers((response.data.members as any[]) || []);
      }
    } catch (error) {
      console.error("Failed to fetch members:", error);
    } finally {
      setLoadingMembers(false);
    }
  };

  const fetchJoinRequests = async () => {
    if (!groupUuid) return;

    setLoadingRequests(true);
    try {
      const response = await groupsApi.getJoinRequests(groupUuid);
      if (response.success && response.data) {
        setJoinRequests((response.data.requests as any[]) || []);
      }
    } catch (error) {
      console.error("Failed to fetch join requests:", error);
    } finally {
      setLoadingRequests(false);
    }
  };

  const fetchBannedUsers = async () => {
    if (!groupUuid) return;

    setLoadingBannedUsers(true);
    try {
      const response = await groupsApi.getGroupBans(groupUuid);
      if (response.success && response.data) {
        setBannedUsers((response.data.bans as any[]) || []);
      }
    } catch (error) {
      console.error("Failed to fetch banned users:", error);
    } finally {
      setLoadingBannedUsers(false);
    }
  };

  // Fetch roles when Roles section is active (refresh roles list)
  useEffect(() => {
    const fetchRoles = async () => {
      if (!groupUuid || activeSection !== "Roles") return;
      setLoadingRoles(true);
      try {
        const response = await groupsApi.getGroupRoles(groupUuid);
        if (response.success && response.data) {
          setRoles((response.data.roles as any[]) || []);
        }
      } catch (error) {
        console.error("Error fetching roles:", error);
      } finally {
        setLoadingRoles(false);
      }
    };

    if (activeSection === "Members") {
      fetchMembers();
      fetchJoinRequests();
      fetchBannedUsers();
    } else if (activeSection === "Roles") {
      fetchRoles();
    } else if (activeSection === "Group Payouts") {
      fetchMembers();
      fetchGroupBalance();
      fetchPayoutHistory();
    } else if (activeSection === "Audit Logs") {
      fetchAuditLogs(0);
    }
  }, [groupUuid, activeSection]);

  const fetchGroupBalance = async () => {
    if (!groupUuid) return;
    setLoadingBalance(true);
    try {
      const response = await groupsApi.getGroupBalance(groupUuid);
      if (response.success && response.data) {
        setGroupBalance(response.data.groupBalance);
      }
    } catch (error) {
      console.error("Failed to fetch group balance:", error);
    } finally {
      setLoadingBalance(false);
    }
  };

  const fetchAuditLogs = async (offset: number) => {
    if (!groupUuid) return;
    setLoadingAuditLogs(true);
    setAuditLogsError(false);
    try {
      const response = await groupsApi.getGroupAuditLogs(groupUuid, offset);
      if (!response.success) setAuditLogsError(true);
      if (response.success && response.data) {
        const logs = (response.data.logs as any[]) || [];
        if (offset === 0) {
          setAuditLogs(logs);
        } else {
          setAuditLogs((prev) => [...prev, ...logs]);
        }
        setAuditLogsTotal(response.data.total ?? 0);
        setAuditLogsOffset(offset);
      }
    } catch (error) {
      console.error("Failed to fetch audit logs:", error);
      setAuditLogsError(true);
    } finally {
      setLoadingAuditLogs(false);
    }
  };

  const fetchPayoutHistory = async () => {
    if (!groupUuid) return;
    setLoadingPayoutHistory(true);
    try {
      const response = await groupsApi.getGroupPayouts(groupUuid);
      if (response.success && response.data) {
        setPayoutHistory((response.data.payouts as any[]) || []);
      }
    } catch (error) {
      console.error("Failed to fetch payout history:", error);
    } finally {
      setLoadingPayoutHistory(false);
    }
  };

  const handleSendPayout = async () => {
    if (!groupUuid || !payoutMemberId) return;
    setPayoutError(null);

    const parsedAmount = parseInt(payoutAmount, 10);
    if (!Number.isInteger(parsedAmount) || parsedAmount <= 0) {
      setPayoutError("Enter a valid positive amount");
      return;
    }

    setSendingPayout(true);
    try {
      const response = await groupsApi.createGroupPayout(groupUuid, {
        userId: payoutMemberId,
        amount: parsedAmount,
      });
      if (response.success) {
        setSuccessMessage({ title: "Payout Sent", message: "The payout was sent successfully." });
        setShowSuccessModal(true);
        setPayoutMemberId("");
        setPayoutAmount("");
        fetchGroupBalance();
        fetchPayoutHistory();
      } else {
        setPayoutError(response.message || response.error || "Failed to send payout");
      }
    } catch (error) {
      console.error("Failed to send payout:", error);
      setPayoutError("Failed to send payout");
    } finally {
      setSendingPayout(false);
    }
  };

  // Helper function to get role name by ID
  const getRoleName = (roleId: string | null) => {
    if (!roleId) return "Unknown";
    const role = roles.find(r => r.id === roleId);
    return role ? role.name : "Unknown";
  };

  // Handle alliance search
  const handleAllianceSearch = async () => {
    if (!allianceSearch.trim() || allianceSearch.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    setSearching(true);
    try {
      const response = await groupsApi.searchGroups(allianceSearch.trim());
      if (response.success && response.data) {
        const groups = (response.data.groups as any[]) || [];
        const filtered = groups.filter(
          (g) => g.id !== groupUuid && !alliances.some((a) => a.allied_group_id === g.id)
        );
        setSearchResults(filtered);
      }
    } catch (error) {
      console.error("Error searching groups:", error);
    } finally {
      setSearching(false);
    }
  };

  // Handle send alliance request
  const handleSendAllianceRequest = async (targetGroupId: string) => {
    if (!groupUuid) return;

    try {
      const response = await groupsApi.sendAllianceRequest(groupUuid, targetGroupId);
      if (response.success) {
        setSuccessMessage({
          title: "Success",
          message: "Alliance request sent successfully!",
        });
        setShowSuccessModal(true);
        setAllianceSearch("");
        setSearchResults([]);
      } else {
        setSuccessMessage({
          title: "Error",
          message: response.error || response.message || "Failed to send alliance request",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error sending alliance request:", error);
      setSuccessMessage({
        title: "Error",
        message: "An error occurred while sending alliance request",
      });
      setShowSuccessModal(true);
    }
  };

  // Handle accept alliance request
  const handleAcceptAllianceRequest = async (allianceId: string) => {
    if (!groupUuid) return;

    try {
      const response = await groupsApi.respondToAllianceRequest(groupUuid, allianceId, "accept");
      if (response.success) {
        const alliancesResponse = await groupsApi.getGroupAlliances(groupUuid);
        if (alliancesResponse.success && alliancesResponse.data) {
          setAlliances((alliancesResponse.data.alliances as any[]) || []);
        }
        const requestsResponse = await groupsApi.getAllianceRequests(groupUuid);
        if (requestsResponse.success && requestsResponse.data) {
          setAllianceRequests((requestsResponse.data.requests as any[]) || []);
        }
        setSuccessMessage({
          title: "Success",
          message: "Alliance request accepted!",
        });
        setShowSuccessModal(true);
      } else {
        setSuccessMessage({
          title: "Error",
          message: response.error || response.message || "Failed to accept alliance request",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error accepting alliance request:", error);
      setSuccessMessage({
        title: "Error",
        message: "An error occurred while accepting alliance request",
      });
      setShowSuccessModal(true);
    }
  };

  // Handle decline alliance request
  const handleDeclineAllianceRequest = async (allianceId: string) => {
    if (!groupUuid) return;

    try {
      const response = await groupsApi.respondToAllianceRequest(groupUuid, allianceId, "decline");
      if (response.success) {
        const requestsResponse = await groupsApi.getAllianceRequests(groupUuid);
        if (requestsResponse.success && requestsResponse.data) {
          setAllianceRequests((requestsResponse.data.requests as any[]) || []);
        }
        setSuccessMessage({
          title: "Success",
          message: "Alliance request declined",
        });
        setShowSuccessModal(true);
      } else {
        setSuccessMessage({
          title: "Error",
          message: response.error || response.message || "Failed to decline alliance request",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error declining alliance request:", error);
      setSuccessMessage({
        title: "Error",
        message: "An error occurred while declining alliance request",
      });
      setShowSuccessModal(true);
    }
  };

  // Handle remove alliance
  const handleRemoveAlliance = async (allianceId: string) => {
    if (!groupUuid) return;

    try {
      const response = await groupsApi.removeAlliance(groupUuid, allianceId);
      if (response.success) {
        const alliancesResponse = await groupsApi.getGroupAlliances(groupUuid);
        if (alliancesResponse.success && alliancesResponse.data) {
          setAlliances((alliancesResponse.data.alliances as any[]) || []);
        }
        setSuccessMessage({
          title: "Success",
          message: "Alliance removed successfully",
        });
        setShowSuccessModal(true);
      } else {
        setSuccessMessage({
          title: "Error",
          message: response.error || response.message || "Failed to remove alliance",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error removing alliance:", error);
      setSuccessMessage({
        title: "Error",
        message: "An error occurred while removing alliance",
      });
      setShowSuccessModal(true);
    }
  };

  // Handle accept join request
  const handleAcceptRequest = async (requestId: string) => {
    if (!groupUuid) return;

    try {
      const response = await groupsApi.acceptJoinRequest(groupUuid, requestId);
      if (response.success) {
        setSuccessMessage({
          title: "Success",
          message: "Join request accepted successfully!",
        });
        setShowSuccessModal(true);
        fetchJoinRequests();
        fetchMembers();
      } else {
        setSuccessMessage({
          title: "Error",
          message: response.error || "Failed to accept join request",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error accepting join request:", error);
      setSuccessMessage({
        title: "Error",
        message: "Failed to accept join request",
      });
      setShowSuccessModal(true);
    }
  };

  // Handle reject join request
  const handleRejectRequest = async (requestId: string) => {
    if (!groupUuid) return;

    if (!confirm("Are you sure you want to reject this join request?")) return;

    try {
      const response = await groupsApi.rejectJoinRequest(groupUuid, requestId);
      if (response.success) {
        setSuccessMessage({
          title: "Success",
          message: "Join request rejected successfully!",
        });
        setShowSuccessModal(true);
        fetchJoinRequests();
      } else {
        setSuccessMessage({
          title: "Error",
          message: response.error || "Failed to reject join request",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error rejecting join request:", error);
      setSuccessMessage({
        title: "Error",
        message: "Failed to reject join request",
      });
      setShowSuccessModal(true);
    }
  };

  // Handle role assignment confirmation
  const handleRoleChangeRequest = (memberId: string, memberName: string, newRoleId: string) => {
    const newRoleName = getRoleName(newRoleId);
    setPendingRoleChange({ memberId, memberName, newRoleId, newRoleName });
    setShowRoleConfirmModal(true);
  };

  // Confirm and apply role change
  const handleConfirmRoleChange = async () => {
    if (!pendingRoleChange) return;

    setAssigningRole(true);
    try {
      const response = await groupsApi.updateMemberRole(
        groupUuid || groupId,
        pendingRoleChange.memberId,
        pendingRoleChange.newRoleId
      );

      if (response.success) {
        setMembers(
          members.map((m) =>
            m.user_id === pendingRoleChange.memberId
              ? { ...m, role_id: pendingRoleChange.newRoleId }
              : m
          )
        );
        setShowRoleConfirmModal(false);
        setPendingRoleChange(null);
        setSuccessMessage({
          title: "Success",
          message: `Role updated to ${pendingRoleChange.newRoleName} successfully!`,
        });
        setShowSuccessModal(true);
      } else {
        setSuccessMessage({
          title: "Error",
          message: response.error || "Failed to update role",
        });
        setShowSuccessModal(true);
        setShowRoleConfirmModal(false);
        setPendingRoleChange(null);
      }
    } catch (error) {
      console.error("Error updating role:", error);
      setSuccessMessage({
        title: "Error",
        message: "An error occurred while updating role",
      });
      setShowSuccessModal(true);
      setShowRoleConfirmModal(false);
      setPendingRoleChange(null);
    } finally {
      setAssigningRole(false);
    }
  };

  // Cancel role change
  const handleCancelRoleChange = () => {
    setShowRoleConfirmModal(false);
    setPendingRoleChange(null);
  };

  const isOwner = !!currentUserId && groupData?.owner_id === currentUserId;

  const handleEmblemUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      setEmblemPreview(reader.result as string);
    };
    reader.readAsDataURL(file);

    setUploadingIcon(true);
    try {
      const response = await uploadApi.uploadImage(file, "group-images");
      if (response.success && response.data) {
        setIconUrl(response.data.url as string);
        setSuccessMessage({
          title: "Success",
          message: "Icon uploaded successfully! Don't forget to save changes.",
        });
        setShowSuccessModal(true);
      } else {
        setSuccessMessage({
          title: "Error",
          message: response.error || "Failed to upload icon",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error uploading icon:", error);
      setSuccessMessage({
        title: "Error",
        message: "An error occurred while uploading icon",
      });
      setShowSuccessModal(true);
    } finally {
      setUploadingIcon(false);
    }
  };

  const handleDeleteCover = async () => {
    if (!groupUuid && !groupId) return;
    if (!confirm("Are you sure you want to delete the group background?")) return;

    setUploadingCover(true);
    try {
      const response = await groupsApi.updateGroup(groupUuid || groupId, {
        coverPhotoUrl: "",
      });
      if (response.success) {
        setCoverPhotoUrl("");
        setCoverPreview(null);
        setSuccessMessage({
          title: "Success",
          message: "Group background deleted successfully!",
        });
        setShowSuccessModal(true);
      } else {
        setSuccessMessage({
          title: "Error",
          message: response.error || "Failed to delete group background",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error deleting cover photo:", error);
      setSuccessMessage({
        title: "Error",
        message: "An error occurred while deleting group background",
      });
      setShowSuccessModal(true);
    } finally {
      setUploadingCover(false);
    }
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      setCoverPreview(reader.result as string);
    };
    reader.readAsDataURL(file);

    setUploadingCover(true);
    try {
      const response = await uploadApi.uploadImage(file, "group-images");
      if (response.success && response.data) {
        setCoverPhotoUrl(response.data.url as string);
        setSuccessMessage({
          title: "Success",
          message: "Cover photo uploaded successfully! Don't forget to save changes.",
        });
        setShowSuccessModal(true);
      } else {
        setSuccessMessage({
          title: "Error",
          message: response.error || "Failed to upload cover photo",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error uploading cover photo:", error);
      setSuccessMessage({
        title: "Error",
        message: "An error occurred while uploading cover photo",
      });
      setShowSuccessModal(true);
    } finally {
      setUploadingCover(false);
    }
  };

  const handleSaveInformation = async () => {
    if (!groupUuid) return;

    if (!groupName.trim()) {
      setSuccessMessage({
        title: "Error",
        message: "Group name is required",
      });
      setShowSuccessModal(true);
      return;
    }

    if (!iconUrl) {
      setSuccessMessage({
        title: "Error",
        message: "Group icon is required",
      });
      setShowSuccessModal(true);
      return;
    }

    setSaving(true);
    try {
      const response = await groupsApi.updateGroup(groupUuid || groupId, {
        name: groupName,
        description: groupDescription,
        iconUrl: iconUrl,
        coverPhotoUrl: coverPhotoUrl || undefined,
        joinSetting: joinSetting,
      });

      if (response.success) {
        setSuccessMessage({
          title: "Success",
          message: "Group information updated successfully!",
        });
        setShowSuccessModal(true);
        const groupResponse = await groupsApi.getGroupById(groupId);
        if (groupResponse.success && groupResponse.data) {
          const group = groupResponse.data.group as any;
          setGroupData(group);
        }
      } else {
        setSuccessMessage({
          title: "Error",
          message: response.error || "Failed to update group information",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error updating group:", error);
      setSuccessMessage({
        title: "Error",
        message: "An error occurred while updating group information",
      });
      setShowSuccessModal(true);
    } finally {
      setSaving(false);
    }
  };

  const handleManualApprovalChange = (value: boolean) => {
    setManualApproval(value);
    if (value && joinSetting === "open") {
      setJoinSetting("approval");
    } else if (!value && joinSetting === "approval") {
      setJoinSetting("open");
    }
  };

  const handleJoinSettingChange = (value: string) => {
    setJoinSetting(value);
    if (value === "approval") {
      setManualApproval(true);
    } else if (value === "open") {
      setManualApproval(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!groupUuid) return;

    setSaving(true);
    try {
      const response = await groupsApi.updateGroupSettings(groupUuid, {
        manualApproval,
        accountAgeRequirement: accountAge,
      });

      if (response.success) {
        setSuccessMessage({
          title: "Success",
          message: "Group settings updated successfully!",
        });
        setShowSuccessModal(true);
      } else {
        setSuccessMessage({
          title: "Error",
          message: response.error || "Failed to update group settings",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error updating settings:", error);
      setSuccessMessage({
        title: "Error",
        message: "An error occurred while updating settings",
      });
      setShowSuccessModal(true);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSocialLinks = async () => {
    if (!groupUuid) return;

    setSaving(true);
    try {
      const response = await groupsApi.updateGroupSocialLinks(groupUuid, {
        discord,
        twitter,
        youtube,
        twitch,
        facebook,
        instagram,
        tiktok,
        website,
        discord_title: discordTitle,
        twitter_title: twitterTitle,
        youtube_title: youtubeTitle,
        twitch_title: twitchTitle,
        facebook_title: facebookTitle,
        instagram_title: instagramTitle,
        tiktok_title: tiktokTitle,
        website_title: websiteTitle,
      });

      if (response.success) {
        setSuccessMessage({
          title: "Success",
          message: "Social links updated successfully!",
        });
        setShowSuccessModal(true);
      } else {
        setSuccessMessage({
          title: "Error",
          message: response.error || "Failed to update social links",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error updating social links:", error);
      setSuccessMessage({
        title: "Error",
        message: "An error occurred while updating social links",
      });
      setShowSuccessModal(true);
    } finally {
      setSaving(false);
    }
  };

  const handleClearForm = () => {
    setSelectedRole(null);
    setRoleName("");
    setRoleDescription("");
    setRoleRank("");
    setRolePermissions({
      postWall: true,
      deleteWallPosts: false,
      postShout: false,
      manageMembers: false,
      deleteMembers: false,
      banMembers: false,
      spendGroupFunds: false,
      advertiseGroup: false,
      manageAds: false,
      manageAlliances: false,
      manageRoles: false,
      manageStore: false,
      manageGames: false,
    });
  };

  const handleSelectRole = (role: any) => {
    setSelectedRole(role);
    setIsCreatingRole(false);
    setRoleName(role.name || "");
    setRoleDescription(role.description || "");
    setRoleRank(role.rank ?? "");
    setRolePermissions({
      postWall: role.can_post_on_wall !== false,
      deleteWallPosts: role.can_delete_wall_posts || false,
      postShout: role.can_post_shout || false,
      manageMembers: role.can_manage_members || false,
      deleteMembers: role.can_delete_members || false,
      banMembers: role.can_ban_members || false,
      spendGroupFunds: role.can_spend_group_funds || false,
      advertiseGroup: role.can_advertise_group || false,
      manageAds: role.can_manage_ads || false,
      manageAlliances: role.can_manage_alliances || false,
      manageRoles: role.can_manage_roles || false,
      manageStore: role.can_manage_store || false,
      manageGames: role.can_manage_games || false,
    });
  };

  const handleSaveRole = async () => {
    if (!groupUuid || !roleName.trim()) return;

    setSaving(true);
    try {
      const roleData = {
        name: roleName,
        description: roleDescription,
        rank: roleRank === "" ? 0 : roleRank,
        canPostOnWall: rolePermissions.postWall,
        canDeleteWallPosts: rolePermissions.deleteWallPosts,
        canPostShout: rolePermissions.postShout,
        canManageMembers: rolePermissions.manageMembers,
        canDeleteMembers: rolePermissions.deleteMembers,
        canBanMembers: rolePermissions.banMembers,
        canSpendGroupFunds: rolePermissions.spendGroupFunds,
        canAdvertiseGroup: rolePermissions.advertiseGroup,
        canManageAds: rolePermissions.manageAds,
        canManageAlliances: rolePermissions.manageAlliances,
        canManageRoles: rolePermissions.manageRoles,
        canManageStore: rolePermissions.manageStore,
        canManageGames: rolePermissions.manageGames,
      };

      let response;
      if (selectedRole) {
        response = await groupsApi.updateGroupRole(groupUuid, selectedRole.id, roleData);
      } else {
        response = await groupsApi.createGroupRole(groupUuid, roleData);
      }

      if (response?.success) {
        setSuccessMessage({
          title: "Success",
          message: selectedRole ? "Role updated successfully!" : "Role created successfully!",
        });
        setShowSuccessModal(true);
        const rolesResponse = await groupsApi.getGroupRoles(groupUuid);
        if (rolesResponse.success && rolesResponse.data) {
          setRoles((rolesResponse.data.roles as any[]) || []);
        }
        if (!selectedRole) {
          handleClearForm();
        }
      } else {
        setSuccessMessage({
          title: "Error",
          message: response?.error || "Failed to save role",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error saving role:", error);
      setSuccessMessage({
        title: "Error",
        message: "An error occurred while saving role",
      });
      setShowSuccessModal(true);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRole = async () => {
    if (!groupUuid || !selectedRole) return;

    setDeletingRole(true);
    try {
      const response = await groupsApi.deleteGroupRole(groupUuid, selectedRole.id);
      setShowDeleteRoleModal(false);

      if (response?.success) {
        setSuccessMessage({
          title: "Success",
          message: "Role deleted successfully!",
        });
        setShowSuccessModal(true);
        handleClearForm();
        const rolesResponse = await groupsApi.getGroupRoles(groupUuid);
        if (rolesResponse.success && rolesResponse.data) {
          setRoles((rolesResponse.data.roles as any[]) || []);
        }
        fetchMembers();
      } else {
        setSuccessMessage({
          title: "Error",
          message: response?.message || response?.error || "Failed to delete role",
        });
        setShowSuccessModal(true);
      }
    } catch (error) {
      console.error("Error deleting role:", error);
      setShowDeleteRoleModal(false);
      setSuccessMessage({
        title: "Error",
        message: "An error occurred while deleting role",
      });
      setShowSuccessModal(true);
    } finally {
      setDeletingRole(false);
    }
  };

  const deleteRoleMemberCount = selectedRole
    ? members.filter((m) => m.role_id === selectedRole.id).length
    : 0;

  const handleAdImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setAdImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const getAdDimensions = () => {
    switch (adFormat) {
      case "banner":
        return "728 x 90";
      case "skyscraper":
        return "160 x 600";
      case "rectangle":
        return "300 x 250";
      default:
        return "728 x 90";
    }
  };

  // Ads state
  const [existingAds, setExistingAds] = useState<any[]>([]);
  const [loadingAds, setLoadingAds] = useState(false);
  const [creatingAd, setCreatingAd] = useState(false);

  useEffect(() => {
    const fetchAds = async () => {
      if (activeSection !== "Advertise Group" || !groupUuid) return;
      setLoadingAds(true);
      try {
        const response = await groupsApi.getGroupAds(groupUuid);
        if (response.success && response.data) {
          setExistingAds((response.data.ads as any[]) || []);
        }
      } catch (error) {
        console.error("Error fetching ads:", error);
      } finally {
        setLoadingAds(false);
      }
    };
    fetchAds();
  }, [activeSection, groupUuid]);

  const handleCreateAd = async () => {
    if (!groupUuid || !adName || !adImage) return;
    setCreatingAd(true);
    try {
      const file = await fetch(adImage).then(r => r.blob());
      const imageFile = new File([file], "ad-image.png", { type: "image/png" });
      const uploadResponse = await uploadApi.uploadImage(imageFile, "group-ad");
      if (!uploadResponse.success || !uploadResponse.data) {
        alert("Failed to upload ad image");
        setCreatingAd(false);
        return;
      }
      const imageUrl = (uploadResponse.data as { url: string }).url;

      const response = await groupsApi.createGroupAd(groupUuid, {
        name: adName,
        format: getAdDimensions(),
        imageUrl,
        adSetName: adSetName || undefined,
        maxBid: parseFloat(maxBid) || 0.10,
        duration: parseInt(adDuration),
      });
      if (response.success && response.data) {
        setExistingAds([response.data.ad as any, ...existingAds]);
        setAdName("");
        setAdImage(null);
        setAdSetName("");
        setMaxBid("0.10");
        setAdTab("manage");
        setSuccessMessage({ title: "Success", message: "Ad created! It will be reviewed by a moderator." });
        setShowSuccessModal(true);
      } else {
        alert(response.error || "Failed to create ad");
      }
    } catch (error) {
      console.error("Error creating ad:", error);
      alert("Failed to create ad");
    } finally {
      setCreatingAd(false);
    }
  };

  const handleToggleAdStatus = async (adId: string, currentStatus: string) => {
    if (!groupUuid) return;
    const newStatus = currentStatus === "running" ? "paused" : "running";
    try {
      const response = await groupsApi.updateGroupAd(groupUuid, adId, newStatus);
      if (response.success) {
        setExistingAds(existingAds.map(ad => ad.id === adId ? { ...ad, status: newStatus } : ad));
      }
    } catch (error) {
      console.error("Error toggling ad:", error);
    }
  };

  const handleDeleteAd = async (adId: string) => {
    if (!groupUuid || !confirm("Delete this ad?")) return;
    try {
      const response = await groupsApi.deleteGroupAd(groupUuid, adId);
      if (response.success) {
        setExistingAds(existingAds.filter(ad => ad.id !== adId));
      }
    } catch (error) {
      console.error("Error deleting ad:", error);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-black flex flex-col">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <Header
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        setSidebarOpen={setSidebarOpen}
      />

      <main className="flex-1">
        <div className="w-full px-4 py-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                Configure {groupName}
              </h1>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                By{" "}
                <a
                  href={`/profile/${groupData?.owner_username}`}
                  className="text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {groupData?.owner_display_name || groupData?.owner_username || "Loading..."}
                </a>
                {groupBalance !== null ? ` · Group Funds: ◈ ${groupBalance.toLocaleString()}` : " · Group Funds: ◈ ..."}
              </p>
            </div>
            <Link href={`/groups/${groupId}`}>
              <button className="px-4 py-2 text-sm bg-gray-200 dark:bg-[#242424] text-gray-900 dark:text-gray-100 rounded hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors">
                Back to Group →
              </button>
            </Link>
          </div>

          <div className="flex gap-6">
            <div className="w-64 flex-shrink-0">
              <div className="bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-[#2a2a2a] rounded-lg overflow-hidden">
                {sections.map((section) => (
                  <button
                    key={section.name}
                    onClick={() => setActiveSection(section.name)}
                    className={`w-full px-4 py-3 text-left text-sm flex items-center justify-between transition-colors ${activeSection === section.name
                        ? "bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 font-medium border-l-4 border-blue-600"
                        : "text-gray-900 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700 border-l-4 border-transparent"
                      }`}
                  >
                    <span>{section.name}</span>
                    {section.hasNew && (
                      <span className="px-2 py-0.5 text-xs bg-blue-600 text-white rounded">
                        New
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1">
              <div className="bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-[#2a2a2a] rounded-lg p-6">
                {loading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                  </div>
                ) : !isOwner && currentUserId !== null ? (
                  <div className="text-center py-12">
                    <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">
                      Access Denied
                    </h3>
                    <p className="text-gray-600 dark:text-gray-400 mb-4">
                      Only the group owner can configure group settings.
                    </p>
                    <Link href={`/groups/${groupId}`}>
                      <button className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors">
                        Back to Group
                      </button>
                    </Link>
                  </div>
                ) : (
                  <>
                  {activeSection === "Information" && (
                    <div className="space-y-8">
                      <div>
                        <label className="block text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">
                          Name
                        </label>
                        <input
                          type="text"
                          value={groupName}
                          onChange={(e) => setGroupName(e.target.value.slice(0, 50))}
                          maxLength={50}
                          className="w-full px-4 py-3 bg-white dark:bg-[#1a1a1a] border border-gray-300 dark:border-[#2a2a2a] rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="Name your group"
                        />
                        <div className="text-right text-sm text-gray-600 dark:text-gray-400 mt-1">
                          {groupName.length} / 50
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">
                          Description
                        </label>
                        <textarea
                          value={groupDescription}
                          onChange={(e) => setGroupDescription(e.target.value.slice(0, 1000))}
                          rows={6}
                          className="w-full px-4 py-3 bg-white dark:bg-[#1a1a1a] border border-gray-300 dark:border-[#2a2a2a] rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                          placeholder="Describe your group"
                        />
                        <div className="text-right text-sm text-gray-600 dark:text-gray-400 mt-1">
                          {groupDescription.length} / 1000
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">
                          Group Icon
                        </label>
                        <div className="border-2 border-dashed border-gray-300 dark:border-[#2a2a2a] rounded-lg p-8">
                          <div className="flex items-start gap-6">
                            <div className="flex-shrink-0">
                              <div className="w-48 h-48 bg-gray-100 dark:bg-[#1a1a1a] rounded-lg overflow-hidden flex items-center justify-center border border-gray-200 dark:border-[#2a2a2a]">
                                {uploadingIcon ? (
                                  <Loader2 className="w-12 h-12 animate-spin text-blue-500" />
                                ) : emblemPreview ? (
                                  <Image
                                    src={emblemPreview}
                                    alt="Preview"
                                    width={192}
                                    height={192}
                                    className="object-cover w-full h-full"
                                  />
                                ) : (
                                  <div className="w-32 h-32 bg-gradient-to-br from-purple-400 via-blue-400 to-blue-600 rounded-lg"></div>
                                )}
                              </div>
                              {emblemPreview && (
                                <p className="text-xs text-gray-600 dark:text-gray-400 mt-2 text-center">
                                  group icon.jpg
                                </p>
                              )}
                            </div>
                            <div className="flex-1 text-center">
                              <p className="text-gray-700 dark:text-gray-300 mb-2">Drag a file here</p>
                              <p className="text-gray-600 dark:text-gray-400 text-sm mb-2">- Or -</p>
                              <label className="inline-block">
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={handleEmblemUpload}
                                  className="hidden"
                                  disabled={uploadingIcon}
                                />
                                <span className="px-6 py-2 bg-gray-200 dark:bg-[#242424] hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-900 dark:text-gray-100 rounded-lg cursor-pointer inline-block text-sm font-medium">
                                  Select an image from your computer
                                </span>
                              </label>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">
                          Group Background
                        </label>
                        <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">
                          Group background must be one of the available dimensions: 720x228, 1440x456
                        </p>
                        <div className="border-2 border-dashed border-gray-300 dark:border-[#2a2a2a] rounded-lg p-8">
                          <div className="flex items-start gap-6">
                            <div className="flex-shrink-0">
                              <div className="w-48 h-32 bg-gray-100 dark:bg-[#1a1a1a] rounded-lg overflow-hidden flex items-center justify-center border border-gray-200 dark:border-[#2a2a2a] relative">
                                {uploadingCover ? (
                                  <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                                ) : coverPreview ? (
                                  <Image
                                    src={coverPreview}
                                    alt="Cover photo preview"
                                    width={192}
                                    height={128}
                                    className="object-cover w-full h-full"
                                  />
                                ) : (
                                  <span className="text-gray-400 text-sm">Preview</span>
                                )}
                              </div>
                              {emblemPreview && (
                                <p className="text-xs text-gray-600 dark:text-gray-400 mt-2 text-center">
                                  group background.jpg
                                </p>
                              )}
                            </div>
                            <div className="flex-1 text-center">
                              <p className="text-gray-700 dark:text-gray-300 mb-2">Drag a file here</p>
                              <p className="text-gray-600 dark:text-gray-400 text-sm mb-2">- Or -</p>
                              <label className="inline-block">
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={handleCoverUpload}
                                  className="hidden"
                                  disabled={uploadingCover}
                                />
                                <span className="px-6 py-2 bg-gray-200 dark:bg-[#242424] hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-900 dark:text-gray-100 rounded-lg cursor-pointer inline-block text-sm font-medium">
                                  Select an image from your computer
                                </span>
                              </label>
                              {(coverPreview || coverPhotoUrl) && (
                                <button
                                  type="button"
                                  onClick={handleDeleteCover}
                                  disabled={uploadingCover}
                                  className="mt-3 block mx-auto px-6 py-2 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 rounded-lg text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  Delete Background
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">
                          Who can join this group?
                        </label>
                        <select
                          value={joinSetting}
                          onChange={(e) => handleJoinSettingChange(e.target.value)}
                          className="w-full px-4 py-3 bg-white dark:bg-[#1a1a1a] border border-gray-300 dark:border-[#2a2a2a] rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="open">Anyone can join</option>
                          <option value="approval">Manual Approval</option>
                          <option value="closed">No one can join</option>
                        </select>
                      </div>

                      <div className="flex gap-3 pt-4">
                        <button
                          onClick={handleSaveInformation}
                          disabled={saving || uploadingIcon || uploadingCover}
                          className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                        >
                          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                          {saving ? "Saving..." : "Save Changes"}
                        </button>
                        <Link href={`/groups/${groupId}`}>
                          <button className="px-6 py-2.5 bg-gray-200 dark:bg-[#242424] text-gray-900 dark:text-gray-100 rounded-lg text-sm font-medium hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors">
                            Cancel
                          </button>
                        </Link>
                      </div>
                    </div>
                  )}

                  {activeSection === "Settings" && (
                  <div className="space-y-8">
                    <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                      Join Requirements
                    </h2>

                    <div className="bg-gray-50 dark:bg-[#242424]/50 border border-gray-200 dark:border-[#2a2a2a] rounded-lg p-5">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-2">
                            Manual Approval
                          </h3>
                          <p className="text-sm text-gray-600 dark:text-gray-400">
                            User requests must be accepted to join group
                          </p>
                        </div>
                        <ToggleSwitch
                          enabled={manualApproval}
                          onChange={handleManualApprovalChange}
                        />
                      </div>
                    </div>

                    <div className="bg-gray-50 dark:bg-[#242424]/50 border border-gray-200 dark:border-[#2a2a2a] rounded-lg p-5">
                      <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-2">
                        Account Age
                      </h3>
                      <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                        Only accounts created more than the selected number of days ago can join.
                      </p>
                      <div className="space-y-3">
                        {[
                          { value: "none", label: "No Restriction" },
                          { value: "1day", label: "1 Day" },
                          { value: "3days", label: "3 Days" },
                          { value: "7days", label: "7 Days" },
                          { value: "30days", label: "30 Days" },
                          { value: "90days", label: "90 Days" },
                        ].map(({ value, label }) => (
                          <label key={value} className="flex items-center gap-3 cursor-pointer">
                            <input
                              type="radio"
                              name="accountAge"
                              checked={accountAge === value}
                              onChange={() => setAccountAge(value as any)}
                              className="w-5 h-5 text-blue-600 border-gray-300 focus:ring-blue-500"
                            />
                            <span className="text-gray-900 dark:text-gray-100 font-medium">{label}</span>
                          </label>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={handleSaveSettings}
                      disabled={saving}
                      className="px-6 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {saving ? "Saving..." : "Save Settings"}
                    </button>

                  </div>
                )}
{activeSection === "Social Links" && (
                  <div className="space-y-6">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                      Social Links
                    </h2>

                    <div>
                      <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
                        Discord
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={discord}
                          onChange={(e) => setDiscord(e.target.value)}
                          placeholder="https://discord.gg/..."
                          className="flex-1 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                        <input
                          type="text"
                          value={discordTitle}
                          onChange={(e) => setDiscordTitle(e.target.value)}
                          placeholder="Title (optional)"
                          className="w-40 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
                        Twitter
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={twitter}
                          onChange={(e) => setTwitter(e.target.value)}
                          placeholder="https://twitter.com/..."
                          className="flex-1 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                        <input
                          type="text"
                          value={twitterTitle}
                          onChange={(e) => setTwitterTitle(e.target.value)}
                          placeholder="Title (optional)"
                          className="w-40 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
                        YouTube
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={youtube}
                          onChange={(e) => setYoutube(e.target.value)}
                          placeholder="https://youtube.com/..."
                          className="flex-1 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                        <input
                          type="text"
                          value={youtubeTitle}
                          onChange={(e) => setYoutubeTitle(e.target.value)}
                          placeholder="Title (optional)"
                          className="w-40 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
                        Twitch
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={twitch}
                          onChange={(e) => setTwitch(e.target.value)}
                          placeholder="https://twitch.tv/..."
                          className="flex-1 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                        <input
                          type="text"
                          value={twitchTitle}
                          onChange={(e) => setTwitchTitle(e.target.value)}
                          placeholder="Title (optional)"
                          className="w-40 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
                        Facebook
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={facebook}
                          onChange={(e) => setFacebook(e.target.value)}
                          placeholder="https://facebook.com/..."
                          className="flex-1 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                        <input
                          type="text"
                          value={facebookTitle}
                          onChange={(e) => setFacebookTitle(e.target.value)}
                          placeholder="Title (optional)"
                          className="w-40 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
                        Instagram
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={instagram}
                          onChange={(e) => setInstagram(e.target.value)}
                          placeholder="https://instagram.com/..."
                          className="flex-1 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                        <input
                          type="text"
                          value={instagramTitle}
                          onChange={(e) => setInstagramTitle(e.target.value)}
                          placeholder="Title (optional)"
                          className="w-40 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
                        TikTok
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={tiktok}
                          onChange={(e) => setTiktok(e.target.value)}
                          placeholder="https://tiktok.com/@..."
                          className="flex-1 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                        <input
                          type="text"
                          value={tiktokTitle}
                          onChange={(e) => setTiktokTitle(e.target.value)}
                          placeholder="Title (optional)"
                          className="w-40 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-2">
                        Website
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={website}
                          onChange={(e) => setWebsite(e.target.value)}
                          placeholder="https://yourwebsite.com"
                          className="flex-1 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                        <input
                          type="text"
                          value={websiteTitle}
                          onChange={(e) => setWebsiteTitle(e.target.value)}
                          placeholder="Title (optional)"
                          className="w-40 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                      </div>
                    </div>

                    <button
                      onClick={handleSaveSocialLinks}
                      disabled={saving}
                      className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                    >
                      {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                      {saving ? "Saving..." : "Save Social Links"}
                    </button>
                  </div>
                )}

                  {activeSection === "Members" && (
                  <div className="space-y-6">
                    <div className="flex border-b border-gray-300 dark:border-[#2a2a2a]">
                      <button
                        onClick={() => setMembersTab("members")}
                        className={`px-6 py-3 text-sm font-semibold transition-colors relative ${membersTab === "members"
                            ? "text-gray-900 dark:text-gray-100"
                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                          }`}
                      >
                        Members
                        {membersTab === "members" && (
                          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></div>
                        )}
                      </button>
                      <button
                        onClick={() => setMembersTab("banned")}
                        className={`px-6 py-3 text-sm font-semibold transition-colors relative ${membersTab === "banned"
                            ? "text-gray-900 dark:text-gray-100"
                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                          }`}
                      >
                        Banned
                        {membersTab === "banned" && (
                          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></div>
                        )}
                      </button>
                      <button
                        onClick={() => setMembersTab("requests")}
                        className={`px-6 py-3 text-sm font-semibold transition-colors relative ${membersTab === "requests"
                            ? "text-gray-900 dark:text-gray-100"
                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                          }`}
                      >
                        Requests
                        {membersTab === "requests" && (
                          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></div>
                        )}
                      </button>
                    </div>

                    {membersTab === "members" && (
                      <div className="space-y-4">
                        <div className="flex gap-3">
                          <div className="flex-1 relative">
                            <input
                              type="text"
                              value={memberSearch}
                              onChange={(e) => setMemberSearch(e.target.value)}
                              placeholder="Search Members"
                              className="w-full px-4 py-2 pl-10 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100 placeholder:text-gray-500 dark:placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-gray-400" />
                          </div>
                          <select
                            value={memberRoleFilter}
                            onChange={(e) => setMemberRoleFilter(e.target.value)}
                            className="px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          >
                            <option value="All">All Roles</option>
                            {roles.map((role) => (
                              <option key={role.id} value={role.id}>
                                {role.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        {loadingMembers ? (
                          <div className="flex items-center justify-center py-12">
                            <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                          </div>
                        ) : members.length === 0 ? (
                          <div className="text-center py-12">
                            <p className="text-gray-600 dark:text-gray-400">No members found</p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {members
                              .filter((member) => {
                                const q = memberSearch.toLowerCase();
                                const matchesSearch =
                                  member.username?.toLowerCase().includes(q) ||
                                  member.display_name?.toLowerCase().includes(q);
                                const matchesRole = memberRoleFilter === "All" || member.role_id === memberRoleFilter;
                                return matchesSearch && matchesRole;
                              })
                              .map((member) => (
                                <div
                                  key={member.user_id}
                                  className="bg-gray-50 dark:bg-[#242424] border border-gray-200 dark:border-[#2a2a2a] rounded-lg p-4"
                                >
                                  <div className="flex items-start gap-3 mb-3">
                                    <Link href={`/profile/${member.username}`} className="flex-shrink-0">
                                      <UserAvatar
                                        userId={member.user_id}
                                        username={member.username}
                                        size={48}
                                        headshot
                                      />
                                    </Link>
                                    <div className="flex-1 min-w-0">
                                      <Link href={`/profile/${member.username}`}>
                                        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate hover:underline">
                                          {member.username}
                                        </h3>
                                      </Link>
                                    </div>
                                    <div className="relative">
                                      <button
                                        onClick={() =>
                                          setOpenMemberMenu(
                                            openMemberMenu === member.user_id ? null : member.user_id
                                          )
                                        }
                                        className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded transition-colors"
                                      >
                                        <MoreHorizontal className="w-4 h-4 text-gray-600 dark:text-gray-400" />
                                      </button>

                                      {openMemberMenu === member.user_id && (
                                        <>
                                          <div
                                            className="fixed inset-0 z-10"
                                            onClick={() => setOpenMemberMenu(null)}
                                          />
                                          <div className="absolute right-0 top-full mt-1 w-32 bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-[#2a2a2a] rounded shadow-lg z-20 py-1">
                                            <button
                                              onClick={async () => {
                                                setOpenMemberMenu(null);
                                                if (confirm(`Kick ${member.username} from the group?`)) {
                                                  const response = await groupsApi.removeMember(
                                                    groupUuid || groupId,
                                                    member.user_id
                                                  );
                                                  if (response.success) {
                                                    setMembers(members.filter((m) => m.user_id !== member.user_id));
                                                    setSuccessMessage({ title: "Success", message: "Member removed successfully" });
                                                    setShowSuccessModal(true);
                                                  } else {
                                                    setSuccessMessage({ title: "Error", message: response.error || "Failed to remove member" });
                                                    setShowSuccessModal(true);
                                                  }
                                                }
                                              }}
                                              className="w-full px-3 py-2 text-left text-sm text-red-600 dark:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                                            >
                                              Kick
                                            </button>
                                            <button
                                              onClick={async () => {
                                                setOpenMemberMenu(null);
                                                if (confirm(`Ban ${member.username} from the group? They will not be able to rejoin unless unbanned.`)) {
                                                  const response = await groupsApi.banMember(
                                                    groupUuid || groupId,
                                                    member.user_id
                                                  );
                                                  if (response.success) {
                                                    setMembers(members.filter((m) => m.user_id !== member.user_id));
                                                    fetchBannedUsers();
                                                    setSuccessMessage({ title: "Success", message: "Member banned successfully" });
                                                    setShowSuccessModal(true);
                                                  } else {
                                                    setSuccessMessage({ title: "Error", message: response.error || response.message || "Failed to ban member" });
                                                    setShowSuccessModal(true);
                                                  }
                                                }
                                              }}
                                              className="w-full px-3 py-2 text-left text-sm text-red-600 dark:text-red-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                                            >
                                              Ban
                                            </button>
                                          </div>
                                        </>
                                      )}
                                    </div>
                                  </div>

                                  <div className="space-y-2">
                                    <div className="text-xs text-gray-500 dark:text-gray-400">
                                      Current Role: <span className="font-semibold text-gray-700 dark:text-gray-300">
                                        {getRoleName(member.role_id)}
                                      </span>
                                    </div>
                                    {member.user_id === groupData?.owner_id ? (
                                      <div className="w-full px-3 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded bg-gray-100 dark:bg-[#242424] text-gray-500 dark:text-gray-400 text-sm flex items-center justify-between">
                                        <span>{getRoleName(member.role_id)}</span>
                                        <span className="text-xs italic">Protected</span>
                                      </div>
                                    ) : (
                                      <select
                                        value={member.role_id || ""}
                                        onChange={(e) => {
                                          const newRoleId = e.target.value;
                                          if (newRoleId && newRoleId !== member.role_id) {
                                            handleRoleChangeRequest(member.user_id, member.username, newRoleId);
                                          }
                                        }}
                                        className="w-full px-3 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded bg-white dark:bg-[#1a1a1a] text-gray-900 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                                      >
                                        {roles.map((role) => (
                                          <option key={role.id} value={role.id}>
                                            {role.name}
                                          </option>
                                        ))}
                                      </select>
                                    )}
                                  </div>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    )}

                    {membersTab === "requests" && (
                      <div className="space-y-4">
                        {loadingRequests ? (
                          <div className="flex items-center justify-center py-12">
                            <Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-blue-400" />
                            <span className="ml-3 text-gray-600 dark:text-gray-400">Loading requests...</span>
                          </div>
                        ) : joinRequests.length > 0 ? (
                          <div className="space-y-3">
                            {joinRequests.map((request) => (
                              <div
                                key={request.id}
                                className="bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-[#2a2a2a] rounded-lg p-4"
                              >
                                <div className="flex items-center gap-4">
                                  <UserAvatar
                                    userId={request.user_id}
                                    username={request.display_name || request.username}
                                    size={48}
                                    headshot
                                    className="flex-shrink-0"
                                  />
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <a
                                        href={`/profile/${request.username}`}
                                        className="text-sm font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                                      >
                                        {request.display_name || request.username}
                                      </a>
                                    </div>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                      Requested {new Date(request.requested_at).toLocaleDateString("en-US", {
                                        month: "short", day: "numeric", year: "numeric",
                                      })}
                                    </p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                      Account age: {Math.floor((Date.now() - new Date(request.user_created_at).getTime()) / (1000 * 60 * 60 * 24))} days
                                    </p>
                                  </div>
                                  <div className="flex gap-2">
                                    <button
                                      onClick={() => handleAcceptRequest(request.id)}
                                      className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded transition-colors"
                                    >
                                      Accept
                                    </button>
                                    <button
                                      onClick={() => handleRejectRequest(request.id)}
                                      className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded transition-colors"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-center py-12">
                            <p className="text-gray-600 dark:text-gray-400">No pending requests</p>
                            <p className="text-sm text-gray-500 dark:text-gray-500 mt-2">
                              Join requests will appear here when manual approval is enabled
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {membersTab === "banned" && (
                      <div className="space-y-4">
                        <div className="relative">
                          <input
                            type="text"
                            value={bannedSearch}
                            onChange={(e) => setBannedSearch(e.target.value)}
                            placeholder="Search Banned Users"
                            className="w-full px-4 py-2 pl-10 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100 placeholder:text-gray-500 dark:placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 dark:text-gray-400" />
                        </div>
                        {loadingBannedUsers ? (
                          <div className="flex items-center justify-center py-12">
                            <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                          </div>
                        ) : bannedUsers.length === 0 ? (
                          <div className="text-center py-12">
                            <p className="text-gray-600 dark:text-gray-400">No users are banned from this group</p>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {bannedUsers
                              .filter((u: any) => !bannedSearch || u.username?.toLowerCase().includes(bannedSearch.toLowerCase()))
                              .map((banned: any) => (
                              <div key={banned.id} className="bg-gray-50 dark:bg-[#242424] border border-gray-200 dark:border-[#2a2a2a] rounded-lg p-4 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                  <UserAvatar
                                    userId={banned.user_id}
                                    username={banned.username}
                                    size={40}
                                    headshot
                                  />
                                  <div>
                                    <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{banned.username}</p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">Banned {banned.created_at ? new Date(banned.created_at).toLocaleDateString() : ''}</p>
                                  </div>
                                </div>
                                <button
                                  onClick={async () => {
                                    if (!confirm(`Unban ${banned.username}?`)) return;
                                    try {
                                      const response = await groupsApi.unbanMember(groupUuid || groupId, banned.user_id);
                                      if (response.success) {
                                        setBannedUsers(bannedUsers.filter((b: any) => b.id !== banned.id));
                                      } else {
                                        setSuccessMessage({ title: "Error", message: response.error || response.message || "Failed to unban member" });
                                        setShowSuccessModal(true);
                                      }
                                    } catch (err) { console.error(err); }
                                  }}
                                  className="px-3 py-1.5 text-xs bg-red-100 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded hover:bg-red-200 dark:hover:bg-red-900/40 font-medium transition-colors"
                                >
                                  Unban
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                  {activeSection === "Roles" && (
                  <div className="space-y-6">
                    <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                      Roles
                    </h2>

                    <div className="flex gap-6">
                      <div className="w-64 flex-shrink-0 space-y-2">
                        {loadingRoles ? (
                          <div className="py-8 text-center">
                            <Loader2 className="w-6 h-6 animate-spin text-blue-600 dark:text-blue-400 mx-auto" />
                          </div>
                        ) : roles.length === 0 ? (
                          <div className="py-4 text-center text-sm text-gray-500 dark:text-gray-400">
                            No custom roles yet. Fill the form to create one.
                          </div>
                        ) : (
                          [...roles].sort((a, b) => {
                            if (a.name === 'Owner') return 1;
                            if (b.name === 'Owner') return -1;
                            return a.rank - b.rank;
                          }).map((role) => (
                            <button
                              key={role.id}
                              onClick={() => handleSelectRole(role)}
                              className={`w-full text-left px-4 py-3 rounded-lg border transition-colors ${selectedRole?.id === role.id
                                  ? "bg-gray-100 dark:bg-[#242424] border-gray-300 dark:border-[#2a2a2a]"
                                  : "bg-white dark:bg-[#1a1a1a] border-gray-200 dark:border-[#2a2a2a] hover:bg-gray-50 dark:hover:bg-gray-700/50"
                                }`}
                            >
                              <div className="font-semibold text-gray-900 dark:text-gray-100">{role.name}</div>
                              <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">Rank: {role.rank}</div>
                            </button>
                          ))
                        )}

                        <button
                          onClick={() => { handleClearForm(); setIsCreatingRole(true); }}
                          className="w-full px-4 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors mt-2"
                        >
                          + Create Role
                        </button>
                      </div>

                      <div className="flex-1 space-y-6">
                        <div>
                          <label className="block text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Name</label>
                          <input
                            type="text"
                            value={roleName}
                            onChange={(e) => setRoleName(e.target.value)}
                            maxLength={100}
                            placeholder="Enter role name"
                            className="w-full px-4 py-2 bg-white dark:bg-[#1a1a1a] border border-gray-300 dark:border-[#2a2a2a] rounded text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <div className="text-right text-xs text-gray-500 dark:text-gray-400 mt-1">{roleName.length}/100</div>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Description</label>
                          <textarea
                            rows={3}
                            value={roleDescription}
                            onChange={(e) => setRoleDescription(e.target.value)}
                            maxLength={1000}
                            placeholder="Enter role description"
                            className="w-full px-4 py-2 bg-white dark:bg-[#1a1a1a] border border-gray-300 dark:border-[#2a2a2a] rounded text-gray-900 dark:text-gray-100 resize-none focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <div className="text-right text-xs text-gray-500 dark:text-gray-400 mt-1">{roleDescription.length}/1000</div>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Rank (0-255)</label>
                          <input
                            type="number"
                            value={roleRank}
                            onChange={(e) => setRoleRank(e.target.value === "" ? "" : parseInt(e.target.value))}
                            min="0"
                            max="255"
                            className="w-full px-4 py-2 bg-white dark:bg-[#1a1a1a] border border-gray-300 dark:border-[#2a2a2a] rounded text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>

                        {/* Posts Section */}
                        <div className="border border-gray-300 dark:border-[#2a2a2a] rounded-lg overflow-hidden">
                          <div className="w-full bg-gray-50 dark:bg-[#242424]/50 px-5 py-3">
                            <h3 className="font-bold text-gray-900 dark:text-gray-100">Posts</h3>
                          </div>
                          <div className="p-5 space-y-4 bg-gray-50 dark:bg-[#1a1a1a]">
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-700 dark:text-gray-100">Post on group wall</span>
                              <ToggleSwitch
                                enabled={rolePermissions.postWall}
                                onChange={(val) => setRolePermissions({ ...rolePermissions, postWall: val })}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-700 dark:text-gray-100">Delete group wall posts</span>
                              <ToggleSwitch
                                enabled={rolePermissions.deleteWallPosts}
                                onChange={(val) => setRolePermissions({ ...rolePermissions, deleteWallPosts: val })}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-700 dark:text-gray-100">Post group shout</span>
                              <ToggleSwitch
                                enabled={rolePermissions.postShout}
                                onChange={(val) => setRolePermissions({ ...rolePermissions, postShout: val })}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Members Section */}
                        <div className="border border-gray-300 dark:border-[#2a2a2a] rounded-lg overflow-hidden">
                          <div className="w-full bg-gray-50 dark:bg-[#242424]/50 px-5 py-3">
                            <h3 className="font-bold text-gray-900 dark:text-gray-100">Members</h3>
                          </div>
                          <div className="p-5 space-y-4 bg-gray-50 dark:bg-[#1a1a1a]">
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-700 dark:text-gray-100">Manage members</span>
                              <ToggleSwitch
                                enabled={rolePermissions.manageMembers}
                                onChange={(val) => setRolePermissions({ ...rolePermissions, manageMembers: val })}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-700 dark:text-gray-100">Delete members</span>
                              <ToggleSwitch
                                enabled={rolePermissions.deleteMembers}
                                onChange={(val) => setRolePermissions({ ...rolePermissions, deleteMembers: val })}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-700 dark:text-gray-100">Ban members</span>
                              <ToggleSwitch
                                enabled={rolePermissions.banMembers}
                                onChange={(val) => setRolePermissions({ ...rolePermissions, banMembers: val })}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Administration Section */}
                        <div className="border border-gray-300 dark:border-[#2a2a2a] rounded-lg overflow-hidden">
                          <div className="w-full bg-gray-50 dark:bg-[#242424]/50 px-5 py-3">
                            <h3 className="font-bold text-gray-900 dark:text-gray-100">Administration</h3>
                          </div>
                          <div className="p-5 space-y-4 bg-gray-50 dark:bg-[#1a1a1a]">
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-700 dark:text-gray-100">Spend group funds</span>
                              <ToggleSwitch
                                enabled={rolePermissions.spendGroupFunds}
                                onChange={(val) => setRolePermissions({ ...rolePermissions, spendGroupFunds: val })}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-700 dark:text-gray-100">Advertise group</span>
                              <ToggleSwitch
                                enabled={rolePermissions.advertiseGroup}
                                onChange={(val) => setRolePermissions({ ...rolePermissions, advertiseGroup: val })}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-700 dark:text-gray-100">Manage ads</span>
                              <ToggleSwitch
                                enabled={rolePermissions.manageAds}
                                onChange={(val) => setRolePermissions({ ...rolePermissions, manageAds: val })}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-700 dark:text-gray-100">Manage alliances</span>
                              <ToggleSwitch
                                enabled={rolePermissions.manageAlliances}
                                onChange={(val) => setRolePermissions({ ...rolePermissions, manageAlliances: val })}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-700 dark:text-gray-100">Manage roles</span>
                              <ToggleSwitch
                                enabled={rolePermissions.manageRoles}
                                onChange={(val) => setRolePermissions({ ...rolePermissions, manageRoles: val })}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-700 dark:text-gray-100">Manage store</span>
                              <ToggleSwitch
                                enabled={rolePermissions.manageStore}
                                onChange={(val) => setRolePermissions({ ...rolePermissions, manageStore: val })}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm text-gray-700 dark:text-gray-100">Manage games</span>
                              <ToggleSwitch
                                enabled={rolePermissions.manageGames}
                                onChange={(val) => setRolePermissions({ ...rolePermissions, manageGames: val })}
                              />
                            </div>
                          </div>
                        </div>

                        {selectedRole ? (
                          <button
                            onClick={handleSaveRole}
                            disabled={!roleName.trim() || saving}
                            className="w-full px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-6"
                          >
                            {saving ? "Saving..." : "Save Changes"}
                          </button>
                        ) : isCreatingRole ? (
                          <button
                            onClick={handleSaveRole}
                            disabled={!roleName.trim() || saving}
                            className="w-full px-6 py-3 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-6"
                          >
                            {saving ? "Creating..." : "Create Role"}
                          </button>
                        ) : null}

                        {selectedRole && selectedRole.name !== 'Owner' && selectedRole.rank !== 255 && (
                          <button
                            type="button"
                            onClick={() => setShowDeleteRoleModal(true)}
                            disabled={saving || deletingRole}
                            className="w-full px-6 py-3 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            Delete Role
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                  {activeSection === "Alliances" && (
                  <div className="space-y-6">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                      Alliances Management
                    </h2>

                    <div className="space-y-3">
                      <div className="flex gap-3">
                        <input
                          type="text"
                          value={allianceSearch}
                          onChange={(e) => setAllianceSearch(e.target.value)}
                          onKeyPress={(e) => e.key === 'Enter' && handleAllianceSearch()}
                          placeholder="Search groups to send alliance request..."
                          className="flex-1 px-4 py-2 border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-gray-50 dark:bg-[#242424] text-gray-900 dark:text-gray-100"
                        />
                        <button
                          onClick={handleAllianceSearch}
                          disabled={searching || allianceSearch.trim().length < 2}
                          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {searching ? "Searching..." : "Search"}
                        </button>
                      </div>

                      {searchResults.length > 0 && (
                        <div className="border border-gray-300 dark:border-[#2a2a2a] rounded-lg p-3 space-y-2 max-h-60 overflow-y-auto">
                          {searchResults.map((group) => (
                            <div key={group.id} className="flex items-center gap-3 p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded">
                              <img src={group.icon_url || '/default-group.png'} alt={group.name} className="w-10 h-10 rounded" />
                              <div className="flex-1">
                                <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{group.name}</h4>
                                <p className="text-xs text-gray-600 dark:text-gray-400">{group.member_count} members</p>
                              </div>
                              <button
                                onClick={() => handleSendAllianceRequest(group.id)}
                                className="px-3 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700"
                              >
                                Send Request
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="border-b border-gray-300 dark:border-[#2a2a2a]">
                      <div className="flex gap-4">
                        <button
                          onClick={() => setAlliancesTab("allies")}
                          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${alliancesTab === "allies"
                              ? "border-blue-600 text-blue-600 dark:text-blue-400"
                              : "border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                            }`}
                        >
                          Allies ({alliances.length})
                        </button>
                        <button
                          onClick={() => setAlliancesTab("requests")}
                          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${alliancesTab === "requests"
                              ? "border-blue-600 text-blue-600 dark:text-blue-400"
                              : "border-transparent text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                            }`}
                        >
                          Requests ({allianceRequests.length})
                        </button>
                      </div>
                    </div>

                    {alliancesTab === "allies" && (
                      <div>
                        {alliances.length === 0 ? (
                          <p className="text-center text-gray-600 dark:text-gray-400 py-8">
                            No alliances yet. Search for groups above to send alliance requests.
                          </p>
                        ) : (
                          <div className="grid grid-cols-2 gap-4">
                            {alliances.map((alliance) => (
                              <div key={alliance.id} className="flex items-center gap-3 p-3 border border-gray-300 dark:border-[#2a2a2a] rounded-lg">
                                <img src={alliance.allied_group_icon || '/default-group.png'} alt={alliance.allied_group_name} className="w-12 h-12 rounded" />
                                <div className="flex-1">
                                  <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{alliance.allied_group_name}</h4>
                                  <p className="text-xs text-gray-600 dark:text-gray-400">{alliance.allied_group_member_count} members</p>
                                </div>
                                <button
                                  onClick={() => handleRemoveAlliance(alliance.id)}
                                  className="text-sm text-red-600 dark:text-red-400 hover:underline"
                                >
                                  Remove
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {alliancesTab === "requests" && (
                      <div>
                        {allianceRequests.length === 0 ? (
                          <p className="text-center text-gray-600 dark:text-gray-400 py-8">No pending alliance requests.</p>
                        ) : (
                          <div className="space-y-3">
                            {allianceRequests.map((request) => (
                              <div key={request.id} className="flex items-center gap-3 p-3 border border-gray-300 dark:border-[#2a2a2a] rounded-lg">
                                <img src={request.requesting_group_icon || '/default-group.png'} alt={request.requesting_group_name} className="w-12 h-12 rounded" />
                                <div className="flex-1">
                                  <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{request.requesting_group_name}</h4>
                                  <p className="text-xs text-gray-600 dark:text-gray-400">{request.requesting_group_member_count} members</p>
                                  <p className="text-xs text-gray-500 dark:text-gray-500 mt-1">
                                    Requested {new Date(request.requested_at).toLocaleDateString()}
                                  </p>
                                </div>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => handleAcceptAllianceRequest(request.id)}
                                    className="px-3 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700"
                                  >
                                    Accept
                                  </button>
                                  <button
                                    onClick={() => handleDeclineAllianceRequest(request.id)}
                                    className="px-3 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700"
                                  >
                                    Decline
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                  {activeSection === "Advertise Group" && (
                  <div className="space-y-6">
                    <div className="flex border-b border-gray-200 dark:border-[#2a2a2a]">
                      <button
                        onClick={() => setAdTab("create")}
                        className={`px-6 py-3 text-sm font-semibold transition-colors relative ${adTab === "create"
                            ? "text-gray-900 dark:text-gray-100"
                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                          }`}
                      >
                        Create Ad
                        {adTab === "create" && <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gray-900 dark:bg-gray-100" />}
                      </button>
                      <button
                        onClick={() => setAdTab("manage")}
                        className={`px-6 py-3 text-sm font-semibold transition-colors relative ${adTab === "manage"
                            ? "text-gray-900 dark:text-gray-100"
                            : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                          }`}
                      >
                        Manage Ads
                        {adTab === "manage" && <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-gray-900 dark:bg-gray-100" />}
                      </button>
                    </div>

                    {adTab === "create" ? (
                      <div className="space-y-6">
                        <div>
                          <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-3">Select Ad Format</h3>
                          <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                            Download, edit and upload one of the following templates:
                          </p>
                          <div className="flex gap-3">
                            {[
                              { key: "banner", label: "728 x 90 Banner", file: "728x90" },
                              { key: "skyscraper", label: "160 x 600 Skyscraper", file: "160x600" },
                            ].map(({ key, label, file }) => (
                              <button
                                key={key}
                                onClick={() => {
                                  setAdFormat(key as any);
                                  const link = document.createElement('a');
                                  link.href = `/ad-templates/${file}-template.png`;
                                  link.download = `adventureblox-${file}-ad-template.png`;
                                  link.click();
                                }}
                                className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors ${adFormat === key
                                    ? "bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900"
                                    : "bg-white dark:bg-[#242424] border border-gray-300 dark:border-[#2a2a2a] text-gray-900 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-600"
                                  }`}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Name your Ad</label>
                          <input
                            type="text"
                            value={adName}
                            onChange={(e) => setAdName(e.target.value)}
                            placeholder="Enter ad name"
                            className="w-full px-4 py-3 bg-gray-50 dark:bg-[#242424] border border-gray-300 dark:border-[#2a2a2a] rounded-lg text-gray-900 dark:text-gray-100 placeholder:text-gray-500 dark:placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">Upload an Ad</label>
                          <div className="border-2 border-dashed border-gray-300 dark:border-[#2a2a2a] rounded-lg p-8 bg-gray-50 dark:bg-[#1a1a1a]">
                            {adImage ? (
                              <div className="relative inline-block w-full max-w-md h-64">
                                <Image
                                  src={adImage}
                                  alt="Ad preview"
                                  fill
                                  className="object-contain rounded border border-gray-300 dark:border-[#2a2a2a]"
                                  style={{
                                    maxWidth: adFormat === "banner" ? "728px" : adFormat === "skyscraper" ? "160px" : "300px",
                                    maxHeight: adFormat === "banner" ? "90px" : adFormat === "skyscraper" ? "600px" : "250px",
                                  }}
                                />
                                <button
                                  onClick={() => setAdImage(null)}
                                  className="absolute -top-2 -right-2 p-1 bg-red-600 hover:bg-red-700 text-white rounded-full transition-colors"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <div className="text-center">
                                <svg className="w-10 h-10 mx-auto mb-3 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                                </svg>
                                <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">Drag an image here</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">- Or -</p>
                                <label className="px-4 py-2 bg-white dark:bg-[#242424] border border-gray-300 dark:border-[#2a2a2a] rounded-lg text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-600 transition-colors cursor-pointer">
                                  Select an image from your computer
                                  <input type="file" accept="image/*" onChange={handleAdImageUpload} className="hidden" />
                                </label>
                              </div>
                            )}
                          </div>
                          <p className="text-xs text-gray-600 dark:text-gray-400 mt-2">
                            The ad needs to be approved by a Moderator before it can be launched from your Ad Page
                          </p>
                        </div>

                        <div>
                          <div className="flex items-start gap-2 mb-3">
                            <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100">Bidding</h3>
                            <div className="group relative">
                              <button className="w-5 h-5 rounded-full border border-gray-400 dark:border-gray-500 flex items-center justify-center text-xs text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700">
                                i
                              </button>
                              <div className="hidden group-hover:block absolute left-0 top-full mt-2 w-64 bg-gray-900 dark:bg-[#242424] text-white text-xs rounded-lg p-3 z-10">
                                The minimum bid price depends on your selected target audience and Ad Format.
                              </div>
                            </div>
                          </div>
                          <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                            The minimum bid price depends on your selected target audience and Ad Format.
                          </p>
                          <div className="flex items-center gap-3">
                            <input
                              type="number"
                              min="0.10"
                              step="0.10"
                              value={maxBid}
                              onChange={(e) => setMaxBid(e.target.value)}
                              className="w-32 border border-gray-300 dark:border-[#2a2a2a] rounded-lg px-3 py-2 text-sm text-gray-900 dark:text-gray-100 bg-white dark:bg-[#242424]"
                            />
                            <span className="text-sm text-gray-600 dark:text-gray-400">AdventureBux / day</span>
                          </div>

                          {/* Duration */}
                          <div className="mt-6">
                            <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-1">Duration</h3>
                            <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">How long do you want your ad to run?</p>
                            <div className="flex gap-2">
                              {[{ label: "24 Hours", value: "24" }, { label: "48 Hours", value: "48" }, { label: "72 Hours", value: "72" }].map(({ label, value }) => (
                                <button
                                  key={value}
                                  onClick={() => setAdDuration(value)}
                                  className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                                    adDuration === value
                                      ? "bg-blue-600 border-blue-600 text-white"
                                      : "border-gray-300 dark:border-[#2a2a2a] text-gray-700 dark:text-gray-300 hover:border-blue-400"
                                  }`}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </div>
                        <div className="flex gap-3 pt-4">
                          <button
                            onClick={handleCreateAd}
                            disabled={!adName || !adImage || creatingAd}
                            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg transition-colors text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {creatingAd ? "Uploading..." : "Upload"}
                          </button>
                          <button
                            onClick={() => { setAdName(""); setAdImage(null); setAdSetName(""); setMaxBid("0.10"); }}
                            className="px-6 py-2.5 bg-gray-200 dark:bg-[#242424] hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-900 dark:text-gray-100 font-medium rounded-lg transition-colors text-sm"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    </div>
                    ) : existingAds.length === 0 ? (
                      <p className="text-sm text-gray-500 dark:text-gray-400 py-4">No ads yet. Create your first ad.</p>
                    ) : (
                      <div className="space-y-6">
                        {(() => {
                          const totalSpent = existingAds.reduce((sum: number, ad: any) => sum + (parseFloat(ad.spent) || 0), 0);
                          const totalImpressions = existingAds.reduce((sum: number, ad: any) => sum + (ad.impressions || 0), 0);
                          const totalClicks = existingAds.reduce((sum: number, ad: any) => sum + (ad.clicks || 0), 0);
                          const ctr = totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(1) : "0.0";
                          return (
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                              {[
                                { label: "Total Spent", value: `◈ ${totalSpent.toFixed(2)}`, sub: "All time", icon: <TrendingUp className="w-5 h-5 text-green-500" /> },
                                { label: "Impressions", value: totalImpressions.toLocaleString(), sub: "Total views", icon: <BarChart3 className="w-5 h-5 text-blue-500" /> },
                                { label: "Clicks", value: totalClicks.toLocaleString(), sub: "Total clicks", icon: <BarChart3 className="w-5 h-5 text-purple-500" /> },
                                { label: "CTR", value: `${ctr}%`, sub: "Click-through rate", icon: <BarChart3 className="w-5 h-5 text-orange-500" /> },
                              ].map(({ label, value, sub, icon }) => (
                                <div key={label} className="bg-gray-50 dark:bg-[#242424] rounded-lg p-4 border border-gray-200 dark:border-[#2a2a2a]">
                                  <div className="flex items-center justify-between mb-2">
                                    <span className="text-sm text-gray-600 dark:text-gray-400">{label}</span>
                                    {icon}
                                  </div>
                                  <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">{value}</p>
                                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{sub}</p>
                                </div>
                              ))}
                            </div>
                          );
                        })()}

                        <div className="border border-gray-300 dark:border-[#2a2a2a] rounded-lg overflow-hidden">
                          <div className="overflow-x-auto">
                            <table className="w-full">
                              <thead className="bg-gray-100 dark:bg-[#242424]">
                                <tr>
                                  {["Ad Name", "Format", "Status", "Impressions", "Clicks", "Spent", "Bid", "Actions"].map((h) => (
                                    <th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-900 dark:text-gray-100 uppercase ${h === "Actions" ? "text-right" : "text-left"}`}>
                                      {h}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                {existingAds.map((ad) => (
                                  <tr key={ad.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                                    <td className="px-4 py-3 text-sm text-gray-900 dark:text-gray-100 font-medium">{ad.name}</td>
                                    <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-400">{ad.format}</td>
                                    <td className="px-4 py-3">
                                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full capitalize ${
                                        ad.status === "running" ? "bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-400"
                                        : ad.status === "pending" ? "bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-400"
                                        : "bg-gray-100 dark:bg-[#242424] text-gray-800 dark:text-gray-400"
                                      }`}>
                                        {ad.status}
                                      </span>
                                    </td>
                                    <td className="px-4 py-3 text-sm text-gray-900 dark:text-gray-100">{(ad.impressions || 0).toLocaleString()}</td>
                                    <td className="px-4 py-3 text-sm text-gray-900 dark:text-gray-100">{ad.clicks || 0}</td>
                                    <td className="px-4 py-3 text-sm text-gray-900 dark:text-gray-100">◈ {parseFloat(ad.spent || 0).toFixed(2)}</td>
                                    <td className="px-4 py-3 text-sm text-gray-900 dark:text-gray-100">{parseFloat(ad.max_bid || 0).toFixed(2)}</td>
                                    <td className="px-4 py-3 text-right">
                                      <button onClick={() => handleToggleAdStatus(ad.id, ad.status)} className="text-sm text-blue-600 dark:text-blue-400 hover:underline mr-3">
                                        {ad.status === "running" ? "Pause" : "Resume"}
                                      </button>
                                      <button onClick={() => handleDeleteAd(ad.id)} className="text-sm text-red-600 dark:text-red-400 hover:underline">
                                        Delete
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                  {activeSection === "Group Payouts" && (
                    <div className="space-y-8">
                      <div>
                        <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-3">Group Balance</h3>
                        <div className="bg-gray-50 dark:bg-[#242424] border border-gray-200 dark:border-[#2a2a2a] rounded-lg p-4">
                          {loadingBalance ? (
                            <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
                          ) : (
                            <p className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                              ◈ {(groupBalance ?? 0).toLocaleString()}
                            </p>
                          )}
                        </div>
                      </div>

                      <div>
                        <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 mb-3">Send Payout</h3>
                        <div className="space-y-4 max-w-md">
                          <div>
                            <label className="block text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Member</label>
                            <input
                              type="text"
                              value={payoutSearch}
                              onChange={(e) => setPayoutSearch(e.target.value)}
                              placeholder="Search by username or display name..."
                              className="w-full px-4 py-2 mb-2 bg-gray-50 dark:bg-[#242424] border border-gray-300 dark:border-[#2a2a2a] rounded-lg text-gray-900 dark:text-gray-100 placeholder:text-gray-500 dark:placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                            />
                            <select
                              value={payoutMemberId}
                              onChange={(e) => setPayoutMemberId(e.target.value)}
                              className="w-full px-4 py-3 bg-gray-50 dark:bg-[#242424] border border-gray-300 dark:border-[#2a2a2a] rounded-lg text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            >
                              <option value="">Select a member</option>
                              {members
                                .filter((member) => {
                                  const q = payoutSearch.toLowerCase();
                                  return !q ||
                                    (member.username || "").toLowerCase().includes(q) ||
                                    (member.display_name || "").toLowerCase().includes(q);
                                })
                                .map((member) => (
                                  <option key={member.user_id} value={member.user_id}>
                                    {member.display_name || member.username}
                                  </option>
                                ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2">Amount</label>
                            <input
                              type="number"
                              min="1"
                              step="1"
                              value={payoutAmount}
                              onChange={(e) => setPayoutAmount(e.target.value)}
                              placeholder="Enter amount"
                              className="w-full px-4 py-3 bg-gray-50 dark:bg-[#242424] border border-gray-300 dark:border-[#2a2a2a] rounded-lg text-gray-900 dark:text-gray-100 placeholder:text-gray-500 dark:placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                          </div>

                          {payoutError && (
                            <p className="text-sm text-red-600 dark:text-red-400">{payoutError}</p>
                          )}

                          <button
                            onClick={handleSendPayout}
                            disabled={sendingPayout || !payoutMemberId || !payoutAmount}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm rounded transition-colors flex items-center gap-2"
                          >
                            {sendingPayout && <Loader2 className="w-4 h-4 animate-spin" />}
                            Send Payout
                          </button>
                        </div>
                      </div>

                    </div>
                  )}

                  {activeSection === "Audit Logs" && (
                    <div>
                      {/* Header row */}
                      <div className="flex items-center gap-3 mb-4">
                        <h3 className="text-base font-semibold text-gray-900 dark:text-gray-100 flex-shrink-0">Audit Log</h3>
                        <input
                          type="text"
                          value={auditSearch}
                          onChange={(e) => setAuditSearch(e.target.value)}
                          placeholder="Search users..."
                          className="flex-1 px-3 py-1.5 text-sm border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-white dark:bg-[#242424] text-gray-900 dark:text-gray-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        <select
                          value={auditFilter}
                          onChange={(e) => setAuditFilter(e.target.value)}
                          className="px-3 py-1.5 text-sm border border-gray-300 dark:border-[#2a2a2a] rounded-lg bg-white dark:bg-[#242424] text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          <option value="All">All</option>
                          <option value="ban">Ban</option>
                          <option value="unban">Unban</option>
                          <option value="kick">Kick</option>
                          <option value="payout">Payout</option>
                          <option value="role_create">Role Created</option>
                          <option value="role_update">Role Updated</option>
                          <option value="role_delete">Role Deleted</option>
                          <option value="member_role_change">Member Role Changed</option>
                          <option value="join_accept">Join Accepted</option>
                          <option value="join_reject">Join Declined</option>
                          <option value="shout_update">Shout</option>
                          <option value="group_update">Group Updated</option>
                          <option value="wall_post_delete">Wall Post Deleted</option>
                          <option value="wall_reply_delete">Wall Reply Deleted</option>
                        </select>
                      </div>

                      {/* Table */}
                      <div className="border border-gray-200 dark:border-[#2a2a2a] rounded-lg overflow-hidden">
                        {/* Column headers */}
                        <div className="grid grid-cols-[140px_1fr_2fr] bg-gray-50 dark:bg-[#111] border-b border-gray-200 dark:border-[#2a2a2a] px-4 py-2">
                          <span className="text-xs font-semibold text-gray-500 dark:text-gray-500 uppercase tracking-wider">Date</span>
                          <span className="text-xs font-semibold text-gray-500 dark:text-gray-500 uppercase tracking-wider">User</span>
                          <span className="text-xs font-semibold text-gray-500 dark:text-gray-500 uppercase tracking-wider">Description</span>
                        </div>

                        {loadingAuditLogs && auditLogs.length === 0 ? (
                          <div className="flex justify-center py-10">
                            <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                          </div>
                        ) : (() => {
                          const filtered = auditLogs.filter((log: any) => {
                            const matchesFilter = auditFilter === "All" || log.action === auditFilter;
                            const matchesSearch = !auditSearch.trim() || (log.actor_username || "").toLowerCase().includes(auditSearch.toLowerCase());
                            return matchesFilter && matchesSearch;
                          });

                          if (filtered.length === 0) {
                            return (
                              <div className="text-center py-10 text-sm text-gray-500 dark:text-gray-400">
                                {auditLogsError ? "Could not load the audit log. Reload the page to try again." : auditLogs.length === 0 ? "No audit log entries yet." : "No entries match your search."}
                              </div>
                            );
                          }

                          return (
                            <div className="divide-y divide-gray-200 dark:divide-[#2a2a2a]">
                              {filtered.map((log: any) => {
                                const details = log.details ?? {};
                                const actor = log.actor_username || "Unknown";
                                // The API sends the timestamp as created_at (createdAt too, once the backend is updated).
                                const date = new Date(log.created_at ?? log.createdAt);
                                const validDate = !Number.isNaN(date.getTime());
                                const dateStr = validDate ? date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "";
                                const timeStr = validDate ? date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "";

                                let description = "";
                                const target = details.targetUsername || details.bannedUserId || details.unbannedUserId || details.kickedUserId || details.recipientUserId || null;
                                if (log.action === "ban") description = `Banned ${target || "a user"}${details.reason ? ` (${details.reason})` : ""}`;
                                else if (log.action === "unban") description = `Unbanned ${target || "a user"}`;
                                else if (log.action === "kick") description = `Kicked ${target || "a user"}`;
                                else if (log.action === "payout") description = `Sent payout of ◈ ${details.amount ?? "?"} to ${target || "a user"}`;
                                else if (log.action === "role_create") description = `Created role "${details.roleName || details.roleId || "unknown"}"`;
                                else if (log.action === "role_update") description = details.roleName ? `Updated role "${details.roleName}"` : "Updated a role";
                                else if (log.action === "role_delete") description = details.roleName ? `Deleted role "${details.roleName}"` : "Deleted a role";
                                else if (log.action === "member_role_change") description = `Changed ${target || "a member"}'s role to ${details.roleName || "no role"}`;
                                else if (log.action === "join_accept") description = `Accepted ${target || "a user"}'s join request`;
                                else if (log.action === "join_reject") description = `Declined ${target || "a user"}'s join request`;
                                else if (log.action === "shout_update") description = details.cleared ? "Cleared the group shout" : "Updated the group shout";
                                else if (log.action === "group_update") description = `Updated the group (${Array.isArray(details.fields) && details.fields.length ? details.fields.join(", ") : "settings"})`;
                                else if (log.action === "wall_post_delete") description = `Deleted a wall post by ${target || "a member"}`;
                                else if (log.action === "wall_reply_delete") description = `Deleted a wall reply by ${target || "a member"}`;
                                else description = log.action;

                                return (
                                  <div key={log.id} className="grid grid-cols-[140px_1fr_2fr] px-4 py-3 hover:bg-gray-50 dark:hover:bg-[#111] transition-colors items-center">
                                    <div>
                                      <p className="text-xs text-gray-700 dark:text-gray-300">{dateStr}</p>
                                      <p className="text-xs text-gray-400 dark:text-gray-500">{timeStr}</p>
                                    </div>
                                    {log.actor_id && log.actor_username ? (
                                      <Link
                                        href={`/profile/${encodeURIComponent(log.actor_username)}`}
                                        className="flex items-center gap-2 min-w-0 hover:underline"
                                      >
                                        <UserAvatar userId={log.actor_id} username={actor} size={28} headshot />
                                        <span className="text-sm text-gray-900 dark:text-gray-100 truncate">{actor}</span>
                                      </Link>
                                    ) : (
                                      <span className="text-sm text-gray-900 dark:text-gray-100 truncate">{actor}</span>
                                    )}
                                    <span className="text-sm text-gray-600 dark:text-gray-400 truncate">{description}</span>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>

                      {auditLogs.length < auditLogsTotal && (
                        <div className="flex justify-center pt-3">
                          <button
                            onClick={() => fetchAuditLogs(auditLogsOffset + 50)}
                            disabled={loadingAuditLogs}
                            className="px-4 py-2 text-sm font-medium bg-gray-100 dark:bg-[#242424] hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg transition-colors flex items-center gap-2 disabled:opacity-50"
                          >
                            {loadingAuditLogs && <Loader2 className="w-4 h-4 animate-spin" />}
                            Load More
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <SuccessModal
        isOpen={showSuccessModal}
        onClose={() => setShowSuccessModal(false)}
        title={successMessage.title}
        message={successMessage.message}
        autoClose={true}
        autoCloseDelay={2000}
      />

      <ConfirmModal
        isOpen={showRoleConfirmModal}
        onClose={handleCancelRoleChange}
        onConfirm={handleConfirmRoleChange}
        title="Confirm Role Change"
        message={`Are you sure you want to change ${pendingRoleChange?.memberName}'s role to ${pendingRoleChange?.newRoleName}?`}
        confirmText="Assign Role"
        cancelText="Cancel"
        loading={assigningRole}
        disabled={assigningRole}
      />

      <ConfirmModal
        isOpen={showDeleteRoleModal}
        onClose={() => setShowDeleteRoleModal(false)}
        onConfirm={handleDeleteRole}
        title="Delete Role"
        message={
          deleteRoleMemberCount > 0
            ? `Delete the role "${selectedRole?.name}"? ${deleteRoleMemberCount} ${deleteRoleMemberCount === 1 ? "member has" : "members have"} this role and will be moved to the ${roles.some((r) => r.name === 'Member') ? '"Member"' : "lowest remaining"} role.`
            : `Delete the role "${selectedRole?.name}"? No members have this role.`
        }
        confirmText="Delete Role"
        cancelText="Cancel"
        variant="danger"
        loading={deletingRole}
        disabled={deletingRole}
      />
    </div>
  );
};

export default ConfigureGroupPage;
