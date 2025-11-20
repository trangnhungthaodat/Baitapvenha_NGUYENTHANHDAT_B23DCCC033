import React, { useState, useEffect, useRef } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ActivityIndicator, Alert, Switch, Dimensions, Platform, SafeAreaView } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';

// Nếu bạn có API Key thật thì điền vào đây. Nếu không, App sẽ tự vẽ đường thẳng giả lập.
const GOOGLE_API_KEY = "DIEN_API_KEY_CUA_BAN_VAO_DAY"; 

// Tọa độ mặc định 
const DEFAULT_REGION = {
  latitude: 21.0056183,
  longitude: 105.8433475,
  latitudeDelta: 0.01,
  longitudeDelta: 0.01,
};

// Tọa độ điểm giao hàng (Cố định 1 điểm giả lập)
const DELIVERY_LOCATION = {
  latitude: 21.0075,
  longitude: 105.8500,
};

export default function App() {
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [routeCoords, setRouteCoords] = useState<any[]>([]); // Chứa danh sách tọa độ đường đi
  const [isTracking, setIsTracking] = useState(false); // Trạng thái bật/tắt theo dõi
  const [loading, setLoading] = useState(false);
  
  const mapRef = useRef<MapView>(null);
  const locationSubscription = useRef<Location.LocationSubscription | null>(null);

  // 1. Xin quyền & Lấy vị trí ban đầu khi mở App
  useEffect(() => {
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Lỗi', 'Cần cấp quyền vị trí để dùng ứng dụng!');
        return;
      }

      let loc = await Location.getCurrentPositionAsync({});
      setLocation(loc);
      
      // Zoom map vào vị trí hiện tại
      if (mapRef.current && loc) {
        mapRef.current.animateToRegion({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
          latitudeDelta: 0.01,
          longitudeDelta: 0.01,
        });
      }
    })();
  }, []);

  // 2. Xử lý bật/tắt theo dõi vị trí (Real-time)
  useEffect(() => {
    if (isTracking) {
      startTracking();
    } else {
      stopTracking();
    }
    return () => stopTracking();
  }, [isTracking]);

  const startTracking = async () => {
    // Theo dõi vị trí liên tục
    locationSubscription.current = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 5000, // Cập nhật mỗi 5 giây
        distanceInterval: 10, // Hoặc di chuyển mỗi 10 mét
      },
      (newLoc) => {
        console.log("📍 Vị trí mới:", newLoc.coords);
        setLocation(newLoc);
        
        // Nếu đang có đường đi, tự động vẽ lại đường mới từ vị trí mới
        if (routeCoords.length > 0) {
           // Gọi lại hàm tìm đường (hoặc chỉ update điểm đầu)
           // Ở đây mình update marker thôi cho nhẹ
        }
      }
    );
  };

  const stopTracking = () => {
    if (locationSubscription.current) {
      locationSubscription.current.remove();
      locationSubscription.current = null;
    }
  };

  // 3. Gọi Google Directions API (Yêu cầu của bài)
  const getDirections = async (currentCoords: any) => {
    if (!currentCoords) return;
    setLoading(true);

    try {
      const mode = 'driving'; // Chế độ lái xe
      const origin = `${currentCoords.latitude},${currentCoords.longitude}`;
      const destination = `${DELIVERY_LOCATION.latitude},${DELIVERY_LOCATION.longitude}`;
      const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${origin}&destination=${destination}&key=${GOOGLE_API_KEY}&mode=${mode}`;

      console.log("Đang gọi API:", url);
      const response = await fetch(url);
      const result = await response.json();

      if (result.routes.length > 0) {
        // NẾU CÓ API KEY: Giải mã đường đi chi tiết
        const points = decodePolyline(result.routes[0].overview_polyline.points);
        setRouteCoords(points);
      } else {
        // NẾU API LỖI: Ném ra lỗi để chạy vào catch (Fallback)
        throw new Error("Không lấy được dữ liệu từ Google");
      }
    } catch (error) {
      console.log("⚠️ Lỗi API (Chuyển sang chế độ vẽ thẳng):", error);
      
      // Tự vẽ đường thẳng nối 2 điểm nếu không gọi được Google API
      setRouteCoords([
        { latitude: currentCoords.latitude, longitude: currentCoords.longitude },
        { latitude: DELIVERY_LOCATION.latitude, longitude: DELIVERY_LOCATION.longitude }
      ]);
      
      if (!isTracking) {
        Alert.alert("Thông báo", "Đang dùng chế độ mô phỏng đường đi (Do chưa cấu hình Google Billing).");
      }
    } finally {
      setLoading(false);
    }
  };

  // Hàm xử lý khi bấm nút
  const handleGetDirectionsPress = () => {
    if (location) {
      getDirections(location.coords);
    } else {
      Alert.alert("Chờ chút", "Đang lấy vị trí GPS...");
    }
  };

  return (
    <View style={styles.container}>
      {/* PHẦN BẢN ĐỒ */}
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={DEFAULT_REGION}
        showsUserLocation={true} // Hiển thị chấm xanh vị trí thật
        showsMyLocationButton={true}
      >
        {/* Marker 1: Khách hàng */}
        <Marker
          coordinate={DELIVERY_LOCATION}
          title="Khách nhận hàng"
          description="Số 1 Đại Cồ Việt"
          pinColor="red"
        />

        {/* Marker 2: Shipper (Vị trí của mình) */}
        {location && (
            <Marker 
                coordinate={{latitude: location.coords.latitude, longitude: location.coords.longitude}}
                title="Shipper (Tôi)"
                pinColor="blue"
            />
        )}

        {/* Vẽ đường đi (Polyline) */}
        {routeCoords.length > 0 && (
          <Polyline
            coordinates={routeCoords}
            strokeWidth={4}
            strokeColor="#00b0ff" // Màu xanh lơ
          />
        )}
      </MapView>

      {/* PHẦN ĐIỀU KHIỂN */}
      <View style={styles.controlPanel}>
        <Text style={styles.title}>📦 Shipper Giao Hàng</Text>
        
        {/* Nút bật tắt theo dõi */}
        <View style={styles.row}>
          <Text style={{fontSize: 16}}>Theo dõi vị trí (Live):</Text>
          <Switch
            value={isTracking}
            onValueChange={setIsTracking}
            trackColor={{ false: "#767577", true: "#81b0ff" }}
            thumbColor={isTracking ? "#007bff" : "#f4f3f4"}
          />
        </View>

        {/* Nút tìm đường */}
        <TouchableOpacity 
            style={styles.btn} 
            onPress={handleGetDirectionsPress}
            disabled={loading}
        >
            {loading ? <ActivityIndicator color="white"/> : <Text style={styles.btnText}>🗺️ Vẽ đường đi giao</Text>}
        </TouchableOpacity>

        {/* Thông tin tọa độ */}
        <Text style={styles.info}>
            {location ? `GPS: ${location.coords.latitude.toFixed(5)}, ${location.coords.longitude.toFixed(5)}` : "Đang định vị..."}
        </Text>
      </View>
    </View>
  );
}

// HELPER: GIẢI MÃ POLYLINE CỦA GOOGLE
const decodePolyline = (t: string) => {
  let points = [];
  let index = 0, len = t.length;
  let lat = 0, lng = 0;
  while (index < len) {
    let b, shift = 0, result = 0;
    do {
      b = t.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    let dlat = ((result & 1) ? ~(result >> 1) : (result >> 1));
    lat += dlat;
    shift = 0;
    result = 0;
    do {
      b = t.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    let dlng = ((result & 1) ? ~(result >> 1) : (result >> 1));
    lng += dlng;
    points.push({ latitude: (lat / 1e5), longitude: (lng / 1e5) });
  }
  return points;
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { width: Dimensions.get('window').width, height: Dimensions.get('window').height },
  controlPanel: {
    position: 'absolute', bottom: 40, left: 20, right: 20,
    backgroundColor: 'white', padding: 20, borderRadius: 20,
    elevation: 10, shadowColor: '#000', shadowOffset: {width:0, height:5}, shadowOpacity: 0.3,
  },
  title: { fontSize: 20, fontWeight: 'bold', marginBottom: 15, textAlign: 'center', color: '#333' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  btn: { backgroundColor: '#007bff', padding: 15, borderRadius: 12, alignItems: 'center' },
  btnText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  info: { marginTop: 10, color: 'gray', fontSize: 12, textAlign: 'center' }
});