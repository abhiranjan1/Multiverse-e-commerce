import React, { useEffect, useState } from "react";
import { View, Text, Button, FlatList, StyleSheet } from "react-native";
import { api } from "../api/client";

export default function CartScreen({ navigation }: any) {
  const [cart, setCart] = useState<any>(null);

  useEffect(() => {
    api("/cart").then(setCart);
  }, []);

  if (!cart) return <Text style={{ padding: 16 }}>Loading...</Text>;

  const vendorIds = Object.keys(cart.byVendor);

  return (
    <View style={styles.container}>
      <FlatList
        data={vendorIds}
        keyExtractor={(v) => v}
        renderItem={({ item: vendorId }) => (
          <View style={styles.vendorBlock}>
            <Text style={styles.vendorLabel}>Vendor {vendorId.slice(0, 8)}</Text>
            {cart.byVendor[vendorId].map((i: any) => (
              <Text key={i.variantId}>
                {i.productId} × {i.quantity} — ₹{i.priceAtAdd * i.quantity}
              </Text>
            ))}
          </View>
        )}
        ListEmptyComponent={<Text>Cart is empty.</Text>}
      />
      <Text style={styles.total}>Grand total: ₹{cart.grandTotal}</Text>
      <Button
        title="Checkout"
        disabled={vendorIds.length === 0}
        onPress={() => navigation.navigate("Checkout")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  vendorBlock: { borderWidth: 1, borderColor: "#eee", borderRadius: 8, padding: 12, marginBottom: 8 },
  vendorLabel: { fontWeight: "600", marginBottom: 4 },
  total: { fontSize: 18, fontWeight: "700", marginVertical: 12 },
});
