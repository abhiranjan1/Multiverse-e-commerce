import React, { useEffect, useState, useCallback } from "react";
import { View, Text, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from "react-native";
import { api } from "../api/client";

/** Module 8.2 on mobile: in-app notification center. */
export default function NotificationsScreen() {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    return api<any[]>("/notifications").then(setNotifications).catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function markRead(id: string) {
    await api(`/notifications/${id}/read`, { method: "POST" });
    load();
  }

  async function markAllRead() {
    await api("/notifications/read-all", { method: "POST" });
    load();
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity onPress={markAllRead} style={styles.markAll}>
        <Text style={{ color: "#007aff" }}>Mark all read</Text>
      </TouchableOpacity>
      <FlatList
        data={notifications}
        keyExtractor={(n) => n.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[styles.card, !item.read && styles.unread]}
            onPress={() => !item.read && markRead(item.id)}
          >
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
            <Text style={styles.time}>{new Date(item.createdAt).toLocaleString()}</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={{ padding: 16, color: "#888" }}>No notifications yet.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  markAll: { alignSelf: "flex-end", marginBottom: 8 },
  card: { borderWidth: 1, borderColor: "#eee", borderRadius: 8, padding: 12, marginBottom: 8, backgroundColor: "white" },
  unread: { backgroundColor: "#f0f7ff", borderColor: "#cfe3fb" },
  title: { fontWeight: "700" },
  body: { color: "#444", marginTop: 2 },
  time: { color: "#999", fontSize: 12, marginTop: 4 },
});
