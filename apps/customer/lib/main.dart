import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'src/screens/account_screen.dart';
import 'src/screens/activity_screen.dart';
import 'src/screens/booking/location_select_screen.dart';
import 'src/screens/booking/receiver_review_screen.dart';
import 'src/screens/booking/vehicle_fare_screen.dart';
import 'src/screens/home_screen.dart';
import 'src/screens/tracking/order_tracking_screen.dart';
import 'src/services/customer_service.dart';
import 'src/theme/app_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  await Supabase.initialize(
    url: 'https://uzxljljjsxchbwqtqryf.supabase.co',
    anonKey:
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV6eGxqbGpqc3hjaGJ3cXRxcnlmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI0MTQxNDcsImV4cCI6MjEwNzk5MDE0N30.wdV7m-q_9aFU3FOzxQKW8RlnUY6Ocin5tRK8bdOEXxw',
  );

  runApp(const TamaleCustomerApp());
}

class TamaleCustomerApp extends StatelessWidget {
  const TamaleCustomerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Tamale Delivery',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light,
      darkTheme: AppTheme.dark,
      home: const CustomerRootShell(),
    );
  }
}

class CustomerRootShell extends StatefulWidget {
  const CustomerRootShell({super.key});

  @override
  State<CustomerRootShell> createState() => _CustomerRootShellState();
}

class _CustomerRootShellState extends State<CustomerRootShell> {
  int _currentIndex = 0;
  final CustomerService _customerService = CustomerService();

  Map<String, dynamic>? _activeDelivery;

  void _startBookingFlow() {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => LocationSelectScreen(
          focusPickup: true,
          onLocationsConfirmed: _onLocationsConfirmed,
        ),
      ),
    );
  }

  void _onLocationsConfirmed(
      String pickup, String dropoff, double distanceKm) {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => VehicleFareScreen(
          pickupAddress: pickup,
          dropoffAddress: dropoff,
          distanceKm: distanceKm,
          customerService: _customerService,
          onVehicleSelected: (vehicleType, fare) {
            _onVehicleSelected(pickup, dropoff, distanceKm, vehicleType, fare);
          },
        ),
      ),
    );
  }

  void _onVehicleSelected(String pickup, String dropoff, double distanceKm,
      String vehicleType, double fare) {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => ReceiverReviewScreen(
          pickupAddress: pickup,
          dropoffAddress: dropoff,
          vehicleType: vehicleType,
          distanceKm: distanceKm,
          fare: fare,
          customerService: _customerService,
          onOrderCreated: (createdOrder) {
            Navigator.popUntil(context, (route) => route.isFirst);
            setState(() => _activeDelivery = createdOrder);
          },
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_activeDelivery != null) {
      return OrderTrackingScreen(
        order: _activeDelivery!,
        customerService: _customerService,
        onDismiss: () => setState(() => _activeDelivery = null),
      );
    }

    final screens = [
      CustomerHomeScreen(onSend: _startBookingFlow),
      CustomerActivityScreen(
        customerService: _customerService,
        onSelectDelivery: (item) => setState(() => _activeDelivery = item),
      ),
      const CustomerAccountScreen(),
    ];

    return Scaffold(
      body: IndexedStack(index: _currentIndex, children: screens),
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: _currentIndex,
        onTap: (index) => setState(() => _currentIndex = index),
        items: const [
          BottomNavigationBarItem(
            icon: Icon(Icons.home_outlined),
            activeIcon: Icon(Icons.home),
            label: 'Home',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.receipt_long_outlined),
            activeIcon: Icon(Icons.receipt_long),
            label: 'Activity',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.person_outline),
            activeIcon: Icon(Icons.person),
            label: 'Account',
          ),
        ],
      ),
    );
  }
}
