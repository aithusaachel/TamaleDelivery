import 'package:flutter/material.dart';

class CustomerHomeScreen extends StatelessWidget {
  final VoidCallback onSend;

  const CustomerHomeScreen({super.key, required this.onSend});

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final cs = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 20,
        title: Text('Tamale Delivery', style: tt.titleLarge),
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 16),
              Text('Send a parcel across Tamale.', style: tt.headlineLarge),
              const SizedBox(height: 8),
              Text(
                'Cash on delivery or paid now.',
                style: tt.bodyLarge?.copyWith(color: cs.onSurfaceVariant),
              ),
              const Spacer(),
              ElevatedButton(
                onPressed: onSend,
                child: const Text('Send a parcel'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
