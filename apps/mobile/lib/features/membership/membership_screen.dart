import 'package:flutter/material.dart';
import '../../core/api_client.dart';
import '../../core/pulse_theme.dart';
import '../health/health_sync_service.dart';

class MembershipScreen extends StatefulWidget {
  const MembershipScreen({
    super.key,
    required this.api,
    this.onSignOut,
  });

  final GymApiClient api;
  final VoidCallback? onSignOut;

  @override
  State<MembershipScreen> createState() => _MembershipScreenState();
}

class _MembershipScreenState extends State<MembershipScreen> {
  final _health = HealthSyncService();
  List<dynamic> _plans = [];
  List<dynamic> _subs = [];
  bool _healthEnabled = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final plans = await widget.api.getPlans();
    final subs = await widget.api.getMySubscriptions();
    final health = await _health.isEnabled();
    if (mounted) {
      setState(() {
        _plans = plans;
        _subs = subs;
        _healthEnabled = health;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = widget.api.session;
    return SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(18, 14, 18, 110),
        children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: pulseCardDecoration(radius: 22),
            child: Row(
              children: [
                ClipOval(
                  child: Image.asset(
                    'assets/images/athlete-avatar.jpg',
                    width: 52,
                    height: 52,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => const CircleAvatar(
                      radius: 26,
                      backgroundColor: PulseColors.surfaceAlt,
                      child: Icon(Icons.person, color: Colors.white),
                    ),
                  ),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        session?.email ?? 'Member',
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: Colors.white,
                        ),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        'Role: ${(session?.role ?? 'member').toUpperCase()}',
                        style: const TextStyle(
                          fontSize: 11.5,
                          color: PulseColors.peach,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ],
                  ),
                ),
                if (widget.onSignOut != null)
                  IconButton(
                    icon: const Icon(Icons.logout_rounded, color: PulseColors.pink),
                    onPressed: widget.onSignOut,
                  ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          if (_message != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: PulseColors.pink.withOpacity(0.14),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Text(
                  _message!,
                  style: const TextStyle(color: PulseColors.peach),
                ),
              ),
            ),
          const Text(
            'My Subscriptions',
            style: TextStyle(
              fontSize: 15.5,
              fontWeight: FontWeight.w700,
              color: Colors.white,
            ),
          ),
          const SizedBox(height: 8),
          ..._subs.map((s) {
            final sub = s as Map<String, dynamic>;
            return Container(
              margin: const EdgeInsets.only(bottom: 8),
              decoration: pulseCardDecoration(radius: 18),
              child: ListTile(
                title: Text(
                  'Status: ${sub['status']}',
                  style: const TextStyle(
                    fontWeight: FontWeight.w600,
                    color: Colors.white,
                  ),
                ),
                subtitle: Text(
                  'Credits: ${sub['remaining_credits'] ?? 'Unlimited'}',
                  style: const TextStyle(color: PulseColors.textMuted),
                ),
                trailing: sub['status'] == 'active'
                    ? TextButton(
                        onPressed: () async {
                          final now = DateTime.now();
                          await widget.api.freezeSubscription(
                            sub['id'] as String,
                            now.add(const Duration(days: 1)),
                            now.add(const Duration(days: 15)),
                          );
                          setState(() =>
                              _message = 'Subscription frozen for 14 days.');
                          await _load();
                        },
                        child: const Text(
                          'Freeze 14d',
                          style: TextStyle(color: PulseColors.orange),
                        ),
                      )
                    : null,
              ),
            );
          }),
          const SizedBox(height: 14),
          const Text(
            'Available Plans',
            style: TextStyle(
              fontSize: 15.5,
              fontWeight: FontWeight.w700,
              color: Colors.white,
            ),
          ),
          const SizedBox(height: 8),
          ..._plans.map((p) {
            final plan = p as Map<String, dynamic>;
            final price =
                ((plan['price_cents'] as int) / 100).toStringAsFixed(2);
            return Container(
              margin: const EdgeInsets.only(bottom: 8),
              decoration: pulseCardDecoration(radius: 18),
              child: ListTile(
                title: Text(
                  plan['name'] as String,
                  style: const TextStyle(
                    fontWeight: FontWeight.w600,
                    color: Colors.white,
                  ),
                ),
                subtitle: Text(
                  '\$$price · ${plan['billing_cycle']}',
                  style: const TextStyle(color: PulseColors.textMuted),
                ),
                trailing: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: PulseColors.pink,
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  onPressed: () async {
                    await widget.api.subscribe(
                      plan['id'] as String,
                      'tok_flutter_demo',
                      'mob-${DateTime.now().microsecondsSinceEpoch}',
                    );
                    setState(
                        () => _message = 'Subscribed to ${plan['name']}!');
                    await _load();
                  },
                  child: const Text('Subscribe'),
                ),
              ),
            );
          }),
          const SizedBox(height: 12),
          Container(
            decoration: pulseCardDecoration(radius: 18),
            child: SwitchListTile(
              title: const Text(
                'Sync Workouts to Apple Health / Health Connect',
                style: TextStyle(fontSize: 13.5, color: Colors.white),
              ),
              activeThumbColor: PulseColors.pink,
              value: _healthEnabled,
              onChanged: (val) async {
                await _health.setEnabled(val);
                setState(() => _healthEnabled = val);
              },
            ),
          ),
          const SizedBox(height: 12),
          OutlinedButton(
            style: OutlinedButton.styleFrom(
              foregroundColor: Colors.white,
              side: const BorderSide(color: PulseColors.border),
              padding: const EdgeInsets.symmetric(vertical: 14),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(14),
              ),
            ),
            onPressed: () async {
              final data = await widget.api.exportPrivacyData();
              setState(() {
                _message =
                    'GDPR export ready (${(data['bookings'] as List).length} bookings).';
              });
            },
            child: const Text('Export My GDPR/CCPA Data'),
          ),
        ],
      ),
    );
  }
}
