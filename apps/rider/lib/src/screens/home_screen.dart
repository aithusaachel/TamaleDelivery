import 'package:flutter/foundation.dart' show kDebugMode;
import 'package:flutter/material.dart';

import '../services/rider_service.dart';
import '../theme/app_theme.dart';
import '../widgets/online_switch.dart';
import '../widgets/wallet_pill.dart';

class RiderHomeScreen extends StatefulWidget {
  final RiderService riderService;
  final VoidCallback onOfferTest;

  const RiderHomeScreen({
    super.key,
    required this.riderService,
    required this.onOfferTest,
  });

  @override
  State<RiderHomeScreen> createState() => _RiderHomeScreenState();
}

class _RiderHomeScreenState extends State<RiderHomeScreen> {
  bool _isOnline = false;
  bool _loading = true;
  bool _toggling = false;
  double _walletBalance = 0.0;
  double _todayEarnings = 0.0;
  int _completedToday = 0;

  @override
  void initState() {
    super.initState();
    _loadRiderStatus();
  }

  Future<void> _loadRiderStatus() async {
    setState(() => _loading = true);
    try {
      final profile = await widget.riderService.getRiderProfile();
      final trips = await widget.riderService.getTripHistory();
      if (!mounted) return;

      final now = DateTime.now();
      final startOfDay = DateTime(now.year, now.month, now.day);
      final todayDelivered = trips.where((t) {
        if (t['status'] != 'delivered') return false;
        final deliveredAt =
            DateTime.tryParse(t['delivered_at']?.toString() ?? '');
        return deliveredAt != null && deliveredAt.isAfter(startOfDay);
      }).toList();

      final earnings = todayDelivered.fold<double>(0, (sum, t) {
        final fare = (t['fare'] as num?)?.toDouble() ?? 0;
        final rate = (t['commission_rate'] as num?)?.toDouble() ?? 0.15;
        return sum + fare * (1 - rate);
      });

      setState(() {
        _isOnline = profile?['is_online'] ?? false;
        _walletBalance =
            (profile?['wallet_balance'] as num?)?.toDouble() ?? 0.0;
        _todayEarnings = earnings;
        _completedToday = todayDelivered.length;
      });
    } catch (_) {
      // Leave defaults. Tapping the wallet pill retries the load.
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _toggleOnline(bool nextState) async {
    setState(() => _toggling = true);
    try {
      final result = await widget.riderService.setOnlineStatus(nextState);
      if (!mounted) return;
      setState(() => _isOnline = result);
    } catch (e) {
      if (!mounted) return;
      final message = e.toString().replaceAll('Exception: ', '');
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(message)),
      );
    } finally {
      if (mounted) setState(() => _toggling = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;

    final body = _loading && !_toggling
        ? const _LoadingState()
        : _isOnline
            ? _OnlineBody(
                todayEarnings: _todayEarnings,
                completedToday: _completedToday,
                toggling: _toggling,
                onToggle: _toggleOnline,
                onOfferTest: widget.onOfferTest,
              )
            : _OfflineBody(
                toggling: _toggling,
                onToggle: _toggleOnline,
                onOfferTest: widget.onOfferTest,
              );

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 20,
        title: Text('Tamale Courier', style: tt.titleLarge),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 20, top: 8, bottom: 8),
            child: WalletPill(
              balance: _walletBalance,
              onTap: _loading ? null : _loadRiderStatus,
            ),
          ),
        ],
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
          child: body,
        ),
      ),
    );
  }
}

class _LoadingState extends StatelessWidget {
  const _LoadingState();

  @override
  Widget build(BuildContext context) {
    return const Center(
      child: SizedBox(
        width: 28,
        height: 28,
        child: CircularProgressIndicator(strokeWidth: 2.4),
      ),
    );
  }
}

class _OfflineBody extends StatelessWidget {
  final bool toggling;
  final ValueChanged<bool> onToggle;
  final VoidCallback onOfferTest;

  const _OfflineBody({
    required this.toggling,
    required this.onToggle,
    required this.onOfferTest,
  });

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final cs = Theme.of(context).colorScheme;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Spacer(flex: 3),
        Text(
          "You're off duty.",
          textAlign: TextAlign.center,
          style: tt.headlineLarge,
        ),
        const SizedBox(height: 8),
        Text(
          'Jobs will start arriving when you turn on.',
          textAlign: TextAlign.center,
          style: tt.bodyLarge?.copyWith(color: cs.onSurfaceVariant),
        ),
        const Spacer(flex: 4),
        OnlineSwitch(
          isOnline: false,
          loading: toggling,
          onToggle: onToggle,
        ),
        if (kDebugMode) ...[
          const SizedBox(height: 8),
          TextButton(
            onPressed: onOfferTest,
            child: const Text('Simulate incoming offer (debug)'),
          ),
        ],
      ],
    );
  }
}

class _OnlineBody extends StatelessWidget {
  final double todayEarnings;
  final int completedToday;
  final bool toggling;
  final ValueChanged<bool> onToggle;
  final VoidCallback onOfferTest;

  const _OnlineBody({
    required this.todayEarnings,
    required this.completedToday,
    required this.toggling,
    required this.onToggle,
    required this.onOfferTest,
  });

  @override
  Widget build(BuildContext context) {
    final tt = Theme.of(context).textTheme;
    final cs = Theme.of(context).colorScheme;
    final tripsLabel =
        completedToday == 1 ? '1 delivery' : '$completedToday deliveries';

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 8),
        Text("You're online", style: tt.headlineLarge),
        const SizedBox(height: 8),
        Text(
          'Listening for jobs within Tamale Central and Aboabo.',
          style: tt.bodyLarge?.copyWith(color: cs.onSurfaceVariant),
        ),
        const SizedBox(height: 28),
        Divider(height: 1, color: cs.outline),
        const SizedBox(height: 28),
        Text('Today', style: tt.labelMedium),
        const SizedBox(height: 8),
        Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: Text(
                'GH₵ ${todayEarnings.toStringAsFixed(2)}',
                style: AppMono.xl(color: cs.onSurface),
              ),
            ),
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Text(tripsLabel, style: tt.labelMedium),
            ),
          ],
        ),
        const Spacer(),
        OnlineSwitch(
          isOnline: true,
          loading: toggling,
          onToggle: onToggle,
        ),
        if (kDebugMode) ...[
          const SizedBox(height: 8),
          TextButton(
            onPressed: onOfferTest,
            child: const Text('Simulate incoming offer (debug)'),
          ),
        ],
      ],
    );
  }
}
