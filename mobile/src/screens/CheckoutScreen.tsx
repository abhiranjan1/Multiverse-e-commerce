import React, { useState } from "react";
import { View, Text, TextInput, Button, StyleSheet } from "react-native";
import { api } from "../api/client";

export default function CheckoutScreen() {
  const [address, setAddress] = useState("");
  const [order, setOrder] = useState<any>(null);
  const [error, setError] = useState("");

  async function placeOrder() {
    try {
      const result = await api("/orders/checkout", {
        method: "POST",
        body: { shippingAddressId: address || "addr_default", paymentMethod: "cod" },
      });
      setOrder(result);
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (order) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Order placed!</Text>
        <Text>Order ID: {order.id}</Text>
        <Text>Grand total: ₹{order.grandTotal}</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Checkout</Text>
      <TextInput
        placeholder="Delivery address"
        value={address}
        onChangeText={setAddress}
        style={styles.input}
      />
      {error ? <Text style={{ color: "red" }}>{error}</Text> : null}
      <Button title="Place order (COD)" onPress={placeOrder} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  title: { fontSize: 22, fontWeight: "700", marginBottom: 12 },
  input: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 12, marginBottom: 12 },
});
