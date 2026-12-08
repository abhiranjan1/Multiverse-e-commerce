import React, { useEffect, useState } from "react";
import { View, Text, Button, StyleSheet, Image, ScrollView, TextInput, FlatList } from "react-native";
import { api, API_HOST } from "../api/client";

/** Module 3.3 on mobile, with Module 8.1 reviews & ratings and product photos. */
export default function ProductDetailScreen({ route, navigation }: any) {
  const { id } = route.params;
  const [product, setProduct] = useState<any>(null);
  const [message, setMessage] = useState("");
  const [reviews, setReviews] = useState<any[]>([]);
  const [newRating, setNewRating] = useState(5);
  const [newText, setNewText] = useState("");
  const [reviewError, setReviewError] = useState("");

  function loadReviews() {
    api<any[]>(`/reviews?productId=${id}`).then(setReviews).catch(() => {});
  }

  useEffect(() => {
    api(`/products/${id}`).then(setProduct);
    loadReviews();
  }, [id]);

  async function addToCart() {
    try {
      await api("/cart/items", {
        method: "POST",
        body: { productId: id, variantId: product.variants[0].id, quantity: 1 },
      });
      setMessage("Added to cart");
    } catch (e: any) {
      setMessage(e.message);
    }
  }

  async function submitReview() {
    try {
      await api("/reviews", { method: "POST", body: { productId: id, rating: newRating, text: newText } });
      setNewText("");
      setReviewError("");
      loadReviews();
      api(`/products/${id}`).then(setProduct);
    } catch (e: any) {
      setReviewError(e.message);
    }
  }

  if (!product) return <Text style={{ padding: 16 }}>Loading...</Text>;

  return (
    <ScrollView style={styles.container}>
      {product.images?.length > 0 && (
        <ScrollView horizontal style={{ marginBottom: 12 }} showsHorizontalScrollIndicator={false}>
          {product.images.map((img: any) => (
            <Image key={img.id} source={{ uri: `${API_HOST}${img.url}` }} style={styles.photo} />
          ))}
        </ScrollView>
      )}

      <Text style={styles.title}>{product.title}</Text>
      <Text>{product.description}</Text>
      {product.ratingAvg ? (
        <Text style={{ marginTop: 4 }}>
          ★ {product.ratingAvg.toFixed(1)} ({product.ratingCount} reviews)
        </Text>
      ) : (
        <Text style={{ color: "#888", marginTop: 4 }}>No reviews yet</Text>
      )}
      <Text style={styles.price}>₹{product.variants[0]?.price}</Text>
      <Button title="Add to cart" onPress={addToCart} />
      {message ? <Text>{message}</Text> : null}
      <Button title="Go to cart" onPress={() => navigation.navigate("Cart")} />

      <View style={styles.divider} />
      <Text style={styles.sectionTitle}>Reviews</Text>
      <FlatList
        scrollEnabled={false}
        data={reviews}
        keyExtractor={(r) => r.id}
        renderItem={({ item }) => (
          <View style={styles.reviewRow}>
            <Text style={{ fontWeight: "600" }}>
              {"★".repeat(item.rating)} <Text style={{ fontWeight: "400", color: "#888" }}>{item.user?.name}</Text>
            </Text>
            {item.text ? <Text>{item.text}</Text> : null}
          </View>
        )}
        ListEmptyComponent={<Text style={{ color: "#888" }}>Be the first to review this product.</Text>}
      />

      <Text style={styles.sectionTitle}>Write a review</Text>
      <Text style={{ color: "#888", marginBottom: 8 }}>Only customers who've ordered this product can review it.</Text>
      <View style={{ flexDirection: "row", marginBottom: 8 }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Text key={n} onPress={() => setNewRating(n)} style={{ fontSize: 24, marginRight: 4, color: n <= newRating ? "#f5a623" : "#ddd" }}>
            ★
          </Text>
        ))}
      </View>
      <TextInput
        placeholder="Share your experience..."
        value={newText}
        onChangeText={setNewText}
        style={styles.input}
        multiline
      />
      {reviewError ? <Text style={{ color: "red" }}>{reviewError}</Text> : null}
      <Button title="Submit review" onPress={submitReview} />
      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  title: { fontSize: 22, fontWeight: "700", marginBottom: 8 },
  price: { fontSize: 18, marginVertical: 12 },
  photo: { width: 220, height: 160, borderRadius: 8, marginRight: 8 },
  divider: { height: 1, backgroundColor: "#eee", marginVertical: 20 },
  sectionTitle: { fontSize: 18, fontWeight: "700", marginBottom: 8, marginTop: 12 },
  reviewRow: { borderBottomWidth: 1, borderBottomColor: "#eee", paddingVertical: 8 },
  input: { borderWidth: 1, borderColor: "#ccc", borderRadius: 8, padding: 10, minHeight: 60, marginBottom: 8 },
});
