import 'package:flutter/material.dart';
import '../tokens.dart';
import 'pressable.dart';

enum TdButtonTone { ink, saffron, soft, ghost, danger, leaf }

/// The pill button used everywhere. Full width by default, 56px tall,
/// optional leading icon and a busy state that keeps its size.
class TdButton extends StatelessWidget {
  const TdButton(this.label, {super.key, this.onTap, this.icon, this.tone = TdButtonTone.ink, this.busy = false, this.expand = true, this.small = false});
  final String label;
  final VoidCallback? onTap;
  final IconData? icon;
  final TdButtonTone tone;
  final bool busy, expand, small;

  (Color, Color) get _colors => switch (tone) {
        TdButtonTone.ink => (Td.ink, Td.paper),
        TdButtonTone.saffron => (Td.saffron, Td.ink),
        TdButtonTone.soft => (Td.paper2, Td.ink),
        TdButtonTone.ghost => (Colors.transparent, Td.ink),
        TdButtonTone.danger => (Td.laterite, Colors.white),
        TdButtonTone.leaf => (Td.leaf, Colors.white),
      };

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = _colors;
    final h = small ? 40.0 : 56.0;
    final content = busy
        ? SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4, color: fg))
        : Row(mainAxisSize: MainAxisSize.min, children: [
            if (icon != null) ...[Icon(icon, size: small ? 16 : 20, color: fg), const SizedBox(width: 8)],
            Flexible(child: Text(label, overflow: TextOverflow.ellipsis, style: TdType.ui(small ? 14 : 16, color: fg, weight: FontWeight.w600))),
          ]);
    return Pressable(
      onTap: busy ? null : onTap,
      child: Container(
        height: h,
        width: expand ? double.infinity : null,
        padding: EdgeInsets.symmetric(horizontal: small ? 16 : 24),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(Td.rPill),
          border: tone == TdButtonTone.ghost ? Border.all(color: Td.ink, width: 1.5) : null,
        ),
        child: content,
      ),
    );
  }
}
