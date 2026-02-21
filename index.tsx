import definePlugin from "@utils/types";
import { FluxDispatcher, React } from "@webpack/common";
import { findByProps, findComponentByCodeLazy, findByPropsLazy } from "@webpack";
import { UserStore, ChannelStore, GuildStore, SelectedChannelStore, VoiceStateStore } from "@webpack/common";
import { Button } from "@components/Button";
import { Tooltip } from "@components/Tooltip";
import { ModalRoot, ModalHeader, ModalContent, ModalFooter, ModalCloseButton, ModalSize, openModal } from "@utils/modal";
import { Heading } from "@components/Heading";
import { Text, TextInput, ChannelRouter, UserProfileActions, UserUtils, SelectedGuildStore } from "@webpack/common";

interface LogEntry {
    id: string; 
    timestamp: number;
    timestampStr: string;
    userId: string;
    username: string;
    discriminator?: string;
    guildId: string;
    channelId: string;
    channelName: string;
    action: "JOIN" | "LEAVE" | "MOVE_IN" | "MOVE_OUT" | "SWITCH";
}

// --------------------------------------------------------------------------------
//  Storeage Access
// --------------------------------------------------------------------------------


let logs: LogEntry[] = [];
let trackedUsers: Set<string> = new Set();
let currentVoiceChannelId: string | null = null;
let isLogging = true;

// --------------------------------------------------------------------------------
//  Components
// --------------------------------------------------------------------------------

const { selectVoiceChannel } = findByPropsLazy("selectVoiceChannel", "selectChannel");

const LoggerModal = (props: any) => {
    const { onClose } = props;
    // Force update  render new logs
    const [_, forceUpdate] = React.useReducer((x) => x + 1, 0);
    const [searchTerm, setSearchTerm] = React.useState("");
    const [expandedRooms, setExpandedRooms] = React.useState<Set<string>>(new Set());

    const toggleRoom = (channelId: string) => {
        const newExpanded = new Set(expandedRooms);
        if (newExpanded.has(channelId)) {
            newExpanded.delete(channelId);
        } else {
            newExpanded.add(channelId);
        }
        setExpandedRooms(newExpanded);
    };

    const handleJoinRoom = (e: any, channelId: string) => {
        e.stopPropagation();
        selectVoiceChannel(channelId);
    };

    const handleViewRoom = (e: any, channelId: string) => {
        e.stopPropagation();
        ChannelRouter.transitionToChannel(channelId);
    };

    const handleUserClick = async (e: any, userId: string) => {
        e.stopPropagation();
        if (UserProfileActions && UserProfileActions.openUserProfileModal) {
            const user = await UserUtils.getUser(userId);
            if (!user) {
                console.warn("User not found: ", userId);
                return;
            }
            UserProfileActions.openUserProfileModal({ 
                userId, 
                guildId: SelectedGuildStore.getGuildId(),
                channelId: SelectedChannelStore.getChannelId(),
                analyticsLocation: { section: "Profile Popout" }
            });
        } else {
            console.warn("UserProfileActions was not found by Vencord.");
        }
    };

    const filteredLogs = logs.filter(
        (l) =>
            l.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
            l.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
            l.channelName.toLowerCase().includes(searchTerm.toLowerCase())
    ).sort((a, b) => b.timestamp - a.timestamp); 

    
    const groupedLogs = filteredLogs.reduce((acc, log) => {
        if (!acc[log.channelId]) {
            acc[log.channelId] = {
                channelName: log.channelName,
                entries: []
            };
        }
        acc[log.channelId].entries.push(log);
        return acc;
    }, {} as Record<string, { channelName: string, entries: LogEntry[] }>);

    return (
        <ModalRoot {...props} size={ModalSize.LARGE}>
            <ModalHeader separator={false}>
                <div style={{ flex: 1 }}>
                    <Heading variant="heading-lg/semibold" style={{ color: "#ffffff" }}>Voice Channel Logs</Heading>
                    <Text variant="text-xs/normal" style={{ color: "#dddddd" }}>
                        Tracking users in your current voice channel.
                    </Text>
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                    <Button
                        size="small"
                        variant="dangerPrimary"
                        onClick={() => {
                            if (confirm("Clear all logs?")) {
                                logs = [];
                                forceUpdate();
                            }
                        }}
                    >
                        Clear
                    </Button>
                    <Button
                        size="small"
                        variant="positive"
                        onClick={() => {
                            const blob = new Blob([JSON.stringify(logs, null, 2)], { type: "application/json" });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = `voice_logs_${Date.now()}.json`;
                            a.click();
                            URL.revokeObjectURL(url);
                        }}
                    >
                        Export JSON
                    </Button>
                    <ModalCloseButton onClick={onClose} />
                </div>
            </ModalHeader>

            <div style={{ padding: "0 16px 8px 16px" }}>
                <TextInput
                    placeholder="Search users, actions, or rooms..."
                    value={searchTerm}
                    onChange={(v: string) => setSearchTerm(v)}
                />
            </div>

            <ModalContent>
                {Object.keys(groupedLogs).length === 0 ? (
                    <div style={{ padding: "24px", textAlign: "center", color: "var(--text-muted)" }}>
                        No logs found.
                    </div>
                ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "12px", paddingBottom: "16px" }}>
                        {Object.entries(groupedLogs).map(([channelId, group]) => {
                            const isExpanded = expandedRooms.has(channelId);
                            // Get active users in this room currently
                            const voiceStates = VoiceStateStore.getVoiceStatesForChannel(channelId) || {};
                            const activeCount = Object.keys(voiceStates).length;

                            return (
                                <div
                                    key={channelId}
                                    style={{
                                        backgroundColor: "var(--background-secondary)",
                                        borderRadius: "8px",
                                        overflow: "hidden",
                                        border: "1px solid var(--background-modifier-accent)",
                                        display: "flex",
                                        flexDirection: "column"
                                    }}
                                >
                                    {/* Room Header / Accordion Toggle */}
                                    <div
                                        onClick={() => toggleRoom(channelId)}
                                        style={{
                                            padding: "12px 16px",
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "center",
                                            cursor: "pointer",
                                            backgroundColor: isExpanded ? "var(--background-secondary-alt)" : "transparent",
                                            transition: "background-color 0.2s ease"
                                        }}
                                    >
                                        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                                <Heading variant="heading-md/semibold" style={{ color: "#ffffff" }}>
                                                    {group.channelName}
                                                </Heading>
                                                <div style={{
                                                    backgroundColor: "var(--background-accent)",
                                                    padding: "2px 6px",
                                                    borderRadius: "12px",
                                                    fontSize: "12px",
                                                    fontWeight: "bold",
                                                    color: "#ffffff"
                                                }}>
                                                    {group.entries.length} Events
                                                </div>
                                            </div>
                                            <Text variant="text-sm/normal" style={{ color: "#dddddd" }}>
                                                {activeCount} active user{activeCount !== 1 ? "s" : ""}
                                            </Text>
                                        </div>

                                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                            <Button
                                                size="small"
                                                variant="secondary"
                                                onClick={(e) => handleViewRoom(e, channelId)}
                                            >
                                                View
                                            </Button>
                                            <Button
                                                size="small"
                                                variant="positive"
                                                onClick={(e) => handleJoinRoom(e, channelId)}
                                            >
                                                Join
                                            </Button>
                                            <div style={{
                                                marginLeft: "8px",
                                                transform: isExpanded ? "rotate(180deg)" : "rotate(0deg)",
                                                transition: "transform 0.2s ease",
                                                color: "var(--interactive-normal)"
                                            }}>
                                                <svg width="24" height="24" viewBox="0 0 24 24">
                                                    <path fill="currentColor" d="M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z" />
                                                </svg>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Expanded Room Content */}
                                    {isExpanded && (
                                        <div style={{
                                            padding: "12px",
                                            display: "flex",
                                            flexDirection: "column",
                                            gap: "4px",
                                            borderTop: "1px solid var(--background-modifier-accent)"
                                        }}>
                                            {group.entries.map((log) => (
                                                <div
                                                    key={log.id}
                                                    style={{
                                                        color: "#FFFFFF",
                                                        display: "flex",
                                                        alignItems: "center",
                                                        padding: "8px 12px",
                                                        backgroundColor: "var(--background-primary)",
                                                        borderRadius: "4px",
                                                        borderLeft: `4px solid ${
                                                            log.action === "JOIN" || log.action === "MOVE_IN"
                                                                ? "var(--text-positive)"
                                                                : "var(--text-danger)"
                                                        }`,
                                                        transition: "background-color 0.1s ease"
                                                    }}
                                                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = "var(--background-modifier-hover)"}
                                                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = "var(--background-primary)"}
                                                >
                                                    <div style={{ width: "80px", fontSize: "12px", color: "#dddddd", marginRight: "8px" }}>
                                                        {log.timestampStr} 
                                                    </div>
                                                    <div
                                                        onClick={(e) => handleUserClick(e, log.userId)}
                                                        style={{ 
                                                            flex: 1, 
                                                            fontWeight: "bold", 
                                                            color: "#ffffff",
                                                            cursor: "pointer"
                                                        }}
                                                        onMouseEnter={(e) => e.currentTarget.style.textDecoration = "underline"}
                                                        onMouseLeave={(e) => e.currentTarget.style.textDecoration = "none"}
                                                    >
                                                        {log.username}
                                                        {log.discriminator && log.discriminator !== "0" && (
                                                            <span style={{ color: "#bbbbbb", fontWeight: "normal" }}>#{log.discriminator}</span>
                                                        )}
                                                    </div>
                                                    <div style={{ 
                                                        marginRight: "8px", 
                                                        fontWeight: "600",
                                                        color: "#FFFFFF",
                                                    }}>
                                                        {log.action}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </ModalContent>
            <ModalFooter>
                <Button onClick={onClose} variant="secondary">
                    Close
                </Button>
            </ModalFooter>
        </ModalRoot>
    );
};

// --------------------------------------------------------------------------------
// Logic
// --------------------------------------------------------------------------------

function logEvent(userId: string, action: LogEntry["action"], channelId: string) {
    if (!isLogging) return;

    const user = UserStore.getUser(userId);
    const channel = ChannelStore.getChannel(channelId);
    const guild = GuildStore.getGuild(channel?.guild_id);

    const now = new Date();
    
    logs.push({
        id: crypto.randomUUID(),
        timestamp: now.getTime(),
        timestampStr: now.toLocaleTimeString(),
        userId: userId,
        username: user?.username || userId,
        discriminator: user?.discriminator,
        guildId: guild?.id || "unknown",
        channelId: channelId,
        channelName: channel?.name || "Unknown Channel",
        action: action
    });
    
    // Limit log size to prevent memory leaks over clear
    if (logs.length > 500) logs.shift();
}

const checkVoiceStates = () => {
    // 1. Get my current status
    const me = UserStore.getCurrentUser();
    if (!me) return;
    
    
    const myChannelId = SelectedChannelStore.getVoiceChannelId();
    
    // I Left Voice
    if (!myChannelId && currentVoiceChannelId) {
        currentVoiceChannelId = null;
        trackedUsers.clear();
        return;
    }

    //  i Joined/Switched Voice
    if (myChannelId && myChannelId !== currentVoiceChannelId) {
        currentVoiceChannelId = myChannelId;
        // Re-initialize tracking for the new channel
        trackedUsers.clear();
        const initialState = VoiceStateStore.getVoiceStatesForChannel(myChannelId);
        if (initialState) {
            Object.keys(initialState).forEach(uid => {
                if (uid !== me.id) trackedUsers.add(uid);
            });
        }
        return;
    }

    if (!myChannelId) return;

    // in the same channel as before Check for discrepancies
    const currentUsersObj = VoiceStateStore.getVoiceStatesForChannel(myChannelId) || {};
    const currentUsers = new Set(Object.keys(currentUsersObj));
    currentUsers.delete(me.id);

    // Check for Joins 
    for (const userId of currentUsers) {
        if (!trackedUsers.has(userId)) {
            logEvent(userId, "JOIN", myChannelId);
            trackedUsers.add(userId);
        }
    }

    // Check for Leaves 
    for (const userId of trackedUsers) {
        if (!currentUsers.has(userId)) {
            // User went away
            // Did they disconnect or switch
            // Check if they are still in voice in a different channel
            const guildId = ChannelStore.getChannel(myChannelId)?.guild_id;
            const newState = VoiceStateStore.getVoiceState(guildId, userId);
            
            if (newState && newState.channelId && newState.channelId !== myChannelId) {
                logEvent(userId, "SWITCH", myChannelId); // Moved to another channel
            } else {
                logEvent(userId, "LEAVE", myChannelId); // Disconnected
            }
            
            trackedUsers.delete(userId);
        }
    }
}

// --------------------------------------------------------------------------------
//  Plugin Definition
// --------------------------------------------------------------------------------

const PanelButton = findComponentByCodeLazy(".GREEN,positionKeyStemOverride:");

function VCLoggerButton(props: any) {
    return (
        <PanelButton
            tooltipText="Open VC Logs"
            icon={() => (
                <svg width="20" height="20" viewBox="0 0 24 24">
                    <path fill="currentColor" d="M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2h12c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z"/>
                </svg>
            )}
            onClick={() => openModal((p) => <LoggerModal {...p} onClose={p.onClose} />)}
        />
    );
}

export default definePlugin({
    name: "VC-Logger",
    description: "Logs users joining/leaving your current voice channel.",
    authors: [{ name: "ahmhesham", id: 1229473464390520882 }],
    patches: [
        {
            find: ".WIDGETS_RTC_UPSELL_COACHMARK)",
            replacement: {
                match: /children:\[(?=.{0,25}?accountContainerRef)/,
                replace: "children:[$self.VCLoggerButton(arguments[0]),"
            }
        }
    ],
    
    
    start() {
        console.log("[VCLogger] Started");
        VoiceStateStore.addChangeListener(checkVoiceStates);
        
        
        checkVoiceStates();
    },

    stop() {
        console.log("[VCLogger] Stopped");
        VoiceStateStore.removeChangeListener(checkVoiceStates);
        logs = [];
        trackedUsers.clear();
    },

    
    // plugin settings
    Settings() {
        return (
            <div>
                <div style={{ marginBottom: 16 }}>
                    <Button onClick={() => openModal((props) => <LoggerModal {...props} onClose={props.onClose} />)}>
                        Open Log Viewer
                    </Button>
                </div>
                <div style={{ color: "var(--text-muted)" }}>
                    Logs are also collected in the background while you are in a Voice Channel.
                </div>
            </div>
        );
    },

    VCLoggerButton: VCLoggerButton
});
//Copyright (c) 2026 ahmhesham