import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import '../tokens.dart';

/// Anything tappable: shrinks slightly while pressed and springs back, with a
/// light haptic tick. Replaces Material ink splashes everywhere.
class Pressable extends StatefulWidget {
  const Pressable({super.key, required this.child, this.onTap, this.scale = 0.97, this.haptic = true});
  final Widget child;
  final VoidCallback? onTap;
  final double scale;
  final bool haptic;
  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _down = false;
  void _set(bool v) { if (widget.onTap != null && v != _down) setState(() => _down = v); }
  @override
  Widget build(BuildContext context) => GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (_) => _set(true),
        onTapCancel: () => _set(false),
        onTapUp: (_) => _set(false),
        onTap: widget.onTap == null ? null : () { if (widget.haptic) HapticFeedback.selectionClick(); widget.onTap!(); },
        child: AnimatedScale(
          scale: _down ? widget.scale : 1,
          duration: _down ? TdMotion.fast : TdMotion.base,
          curve: _down ? TdMotion.ease : TdMotion.spring,
          child: AnimatedOpacity(opacity: widget.onTap == null ? 0.45 : 1, duration: TdMotion.fast, child: widget.child),
        ),
      );
}
