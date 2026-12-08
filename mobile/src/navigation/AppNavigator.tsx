import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import LoginScreen from "../screens/LoginScreen";
import HomeScreen from "../screens/HomeScreen";
import ProductDetailScreen from "../screens/ProductDetailScreen";
import CartScreen from "../screens/CartScreen";
import CheckoutScreen from "../screens/CheckoutScreen";
import OrdersScreen from "../screens/OrdersScreen";
import NotificationsScreen from "../screens/NotificationsScreen";

const Stack = createNativeStackNavigator();

/** Same backend API drives this stack and the web app — one feature set, two clients. */
export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator initialRouteName="Login">
        <Stack.Screen name="Login" component={LoginScreen} options={{ title: "Sign in" }} />
        <Stack.Screen name="Home" component={HomeScreen} options={{ title: "Marketplace" }} />
        <Stack.Screen name="Product" component={ProductDetailScreen} options={{ title: "Product" }} />
        <Stack.Screen name="Cart" component={CartScreen} options={{ title: "Cart" }} />
        <Stack.Screen name="Checkout" component={CheckoutScreen} options={{ title: "Checkout" }} />
        <Stack.Screen name="Orders" component={OrdersScreen} options={{ title: "My Orders" }} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: "Notifications" }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
