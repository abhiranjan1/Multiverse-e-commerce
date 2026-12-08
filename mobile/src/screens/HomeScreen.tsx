import React, { useEffect, useState } from "react";
import { View, Text, FlatList, TouchableOpacity, TextInput, StyleSheet } from "react-native";
import { api } from "../api/client";

/** Module 3.2 / 3.3 on mobile: catalog browse + navigate to product detail. */
export default function HomeScreen({ navigation }: any) {
  const [products, setProducts] = useState<any[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    api<any[]>(`/products${query ? `?q=${encodeURIComponent(query)}` : ""}`)
      .then(setProducts)
      .catch(() => setProducts([]));
  }, [query]);

  return (
    <View style={styles.container}>
      <View style={styles.topLinks}>
        <TouchableOpacity onPress={() => navigation.navigate("Orders")}>
          <Text style={styles.topLink}>My Orders</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => navigation.navigate("Notifications")}>
          <Text style={styles.topLink}>Notifications</Text>
        </TouchableOpacity>
      </View>
      <TextInput placeholder="Search..." value={query} onChangeText={setQuery} style={styles.search} />
      <FlatList
        data={products}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => navigation.navigate("Product", { id: item.id })}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text>₹{item.variants?.[0]?.price}</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={{ padding: 16 }}>No products found.</Text>}
      />
      <TouchableOpacity style={styles.cartButton} onPress={() => navigation.navigate("Cart")}>
        <Text style={{ color: "white" }}>View Cart</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  topLinks: { flexDirection: "row", justifyContent: "flex-end", gap: 16, marginBottom: 12 },
  topLink: { color: "#007aff", fontWeight: "600" },
  search: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 12, marginBottom: 12 },
  card: { borderWidth: 1, borderColor: "#eee", borderRadius: 8, padding: 12, marginBottom: 8 },
  cardTitle: { fontWeight: "600", marginBottom: 4 },
  cartButton: { backgroundColor: "#111", padding: 14, borderRadius: 8, alignItems: "center" },
});
