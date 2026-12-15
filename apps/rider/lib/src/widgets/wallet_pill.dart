import 'package:flutter/material.dart';

import '../theme/app_theme.dart';

class WalletPill extends StatelessWidget {
  final double balance;
  final VoidCallback? onTap;

  const WalletPill({super.key, required this.balance, this.onTap});

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final tt = Theme.of(context).textTheme;
    final isLow = balance < 0;
    final borderColor = isLow ? cs.error : cs.outline;
    final valueColor = isLow ? cs.error : cs.onSurface;

    return Semantics(
      button: onTap != null,
      label: 'Wallet balance GH₵ ${balance.toStringAsFixed(2)}',
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          constraints: const BoxConstraints(minHeight: 44),
          decoration: BoxDecoration(
            color: isLow ? cs.error.withOpacity(0.08) : Colors.transparent,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: borderColor, width: 1),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Wallet', style: tt.labelMedium),
              const SizedBox(width: 8),
              Text(
                'GH₵ ${balance.toStringAsFixed(2)}',
                style: AppMono.small(color: valueColor),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
