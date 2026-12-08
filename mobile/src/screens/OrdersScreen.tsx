import React, { useEffect, useState } from "react";
import { View, Text, FlatList, StyleSheet } from "react-native";
import { api } from "../api/client";

/** Module 5.4 / 9 on mobile: order history with per-vendor shipment status & tracking. */
export default function OrdersScreen() {
  const [orders, setOrders] = useState<any[]>([]);

  useEffect(() => {
    api<any[]>("/orders").then(setOrders).catch(() => {});
  }, []);

  return (
    <View style={styles.container}>
      <FlatList
        data={orders}
        keyExtractor={(o) => o.id}
        renderItem={({ item }) => (
          <View style={styles.orderCard}>
            <Text style={styles.orderId}>Order #{item.id.slice(0, 10)}</Text>
            <Text style={{ color: "#888", marginBottom: 8 }}>₹{item.grandTotal} · {item.paymentStatus}</Text>
            {item.subOrders.map((so: any) => (
              <View key={so.id} style={styles.subOrder}>
                <Text style={styles.status}>{so.status}</Text>
                {so.trackingNumber ? <Text style={{ color: "#666" }}>Tracking: {so.trackingNumber}</Text> : null}
                {so.items.map((i: any, idx: number) => (
                  <Text key={idx} style={{ color: "#444" }}>
                    {i.quantity} × ₹{i.unitPrice}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        )}
        ListEmptyComponent={<Text style={{ padding: 16, color: "#888" }}>No orders yet.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  orderCard: { borderWidth: 1, borderColor: "#eee", borderRadius: 8, padding: 12, marginBottom: 12 },
  orderId: { fontWeight: "700" },
  subOrder: { borderTopWidth: 1, borderTopColor: "#f2f2f2", paddingTop: 8, marginTop: 8 },
  status: { fontWeight: "600", textTransform: "capitalize" },
});
