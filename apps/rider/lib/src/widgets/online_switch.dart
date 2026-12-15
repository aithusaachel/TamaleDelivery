import 'package:flutter/material.dart';

class OnlineSwitch extends StatelessWidget {
  final bool isOnline;
  final bool loading;
  final ValueChanged<bool>? onToggle;

  const OnlineSwitch({
    super.key,
    required this.isOnline,
    this.loading = false,
    this.onToggle,
  });

  @override
  Widget build(BuildContext context) {
    final cs = Theme.of(context).colorScheme;
    final filled = !isOnline;
    final label = isOnline ? 'Go offline' : 'Go online';
    final onPressed =
        (loading || onToggle == null) ? null : () => onToggle!(!isOnline);

    final child = loading
        ? SizedBox(
            width: 22,
            height: 22,
            child: CircularProgressIndicator(
              strokeWidth: 2.4,
              valueColor: AlwaysStoppedAnimation<Color>(
                filled ? Colors.white : cs.onSurface,
              ),
            ),
          )
        : Text(label);

    return SizedBox(
      width: double.infinity,
      child: Semantics(
        button: true,
        label: label,
        child: filled
            ? ElevatedButton(onPressed: onPressed, child: child)
            : OutlinedButton(onPressed: onPressed, child: child),
      ),
    );
  }
}
