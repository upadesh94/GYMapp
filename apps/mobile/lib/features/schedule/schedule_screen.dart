import 'package:flutter/material.dart';
import '../../core/api_client.dart';
import '../../core/pulse_theme.dart';

class ScheduleScreen extends StatefulWidget {
  const ScheduleScreen({super.key, required this.api});

  final GymApiClient api;

  @override
  State<ScheduleScreen> createState() => _ScheduleScreenState();
}

class _ScheduleScreenState extends State<ScheduleScreen> {
  static const _images = [
    'assets/images/workout-strength.jpg',
    'assets/images/workout-hiit.jpg',
    'assets/images/workout-yoga.jpg',
  ];

  List<dynamic> _locations = [];
  List<dynamic> _classes = [];
  List<dynamic> _myBookings = [];
  String? _selectedLocationId;
  String? _status;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final locs = await widget.api.getLocations();
    if (locs.isEmpty) return;
    final locId = _selectedLocationId ?? locs.first['id'] as String;
    final classes = await widget.api.getLocationClasses(locId);
    final bookings = await widget.api.getMyBookings();
    if (mounted) {
      setState(() {
        _locations = locs;
        _selectedLocationId = locId;
        _classes = classes;
        _myBookings = bookings;
      });
    }
  }

  Future<void> _book(String scheduleId) async {
    try {
      final res = await widget.api.bookClass(scheduleId);
      setState(() => _status = 'Booking ${res['status']}!');
      await _load();
    } catch (e) {
      setState(() => _status = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  Future<void> _cancel(String bookingId) async {
    try {
      await widget.api.cancelBooking(bookingId);
      setState(() => _status = 'Booking canceled.');
      await _load();
    } catch (e) {
      setState(() => _status = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  @override
  Widget build(BuildContext context) {
    final isTrainerOrStaff = widget.api.session?.role == 'trainer' ||
        widget.api.session?.role == 'staff' ||
        widget.api.session?.role == 'admin';

    return SafeArea(
      bottom: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(18, 14, 18, 0),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Workouts & Classes',
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w800,
                color: Colors.white,
              ),
            ),
            const SizedBox(height: 10),
            if (_locations.isNotEmpty)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14),
                decoration: pulseCardDecoration(radius: 14),
                child: DropdownButtonHideUnderline(
                  child: DropdownButton<String>(
                    value: _selectedLocationId,
                    isExpanded: true,
                    dropdownColor: PulseColors.surfaceAlt,
                    items: _locations
                        .map(
                          (l) => DropdownMenuItem<String>(
                            value: l['id'] as String,
                            child: Text(
                              l['name'] as String,
                              style: const TextStyle(color: Colors.white),
                            ),
                          ),
                        )
                        .toList(),
                    onChanged: (val) {
                      setState(() => _selectedLocationId = val);
                      _load();
                    },
                  ),
                ),
              ),
            if (_status != null)
              Padding(
                padding: const EdgeInsets.only(top: 10),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  decoration: BoxDecoration(
                    color: PulseColors.pink.withOpacity(0.14),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    _status!,
                    style: const TextStyle(color: PulseColors.peach, fontSize: 12.5),
                  ),
                ),
              ),
            const SizedBox(height: 12),
            Expanded(
              child: ListView.builder(
                padding: const EdgeInsets.only(bottom: 110),
                itemCount: _classes.length,
                itemBuilder: (context, index) {
                  final cls = _classes[index] as Map<String, dynamic>;
                  final activeBooking =
                      _myBookings.cast<Map<String, dynamic>>().where(
                            (b) =>
                                b['schedule_id'] == cls['id'] &&
                                (b['status'] == 'confirmed' ||
                                    b['status'] == 'waitlisted'),
                          );
                  final booking =
                      activeBooking.isNotEmpty ? activeBooking.first : null;

                  return Container(
                    margin: const EdgeInsets.only(bottom: 12),
                    decoration: pulseCardDecoration(radius: 20),
                    clipBehavior: Clip.antiAlias,
                    child: Column(
                      children: [
                        Stack(
                          children: [
                            Image.asset(
                              _images[index % _images.length],
                              height: 110,
                              width: double.infinity,
                              fit: BoxFit.cover,
                              errorBuilder: (_, __, ___) => Container(
                                height: 110,
                                color: PulseColors.surfaceAlt,
                              ),
                            ),
                            Positioned(
                              right: 10,
                              top: 10,
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 4,
                                ),
                                decoration: BoxDecoration(
                                  color: Colors.black.withOpacity(0.65),
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: Text(
                                  '${cls['available_spots']}/${cls['max_capacity']} spots',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    color: PulseColors.peach,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                        Padding(
                          padding: const EdgeInsets.all(14),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      cls['title'] as String,
                                      style: const TextStyle(
                                        fontSize: 15.5,
                                        fontWeight: FontWeight.w700,
                                        color: Colors.white,
                                      ),
                                    ),
                                    const SizedBox(height: 3),
                                    Text(
                                      '${cls['session_type']}',
                                      style: const TextStyle(
                                        fontSize: 12,
                                        color: PulseColors.textMuted,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              if (isTrainerOrStaff)
                                IconButton(
                                  icon: const Icon(
                                    Icons.checklist,
                                    color: PulseColors.orange,
                                  ),
                                  onPressed: () async {
                                    final roster = await widget.api
                                        .getClassRoster(cls['id'] as String);
                                    if (!context.mounted) return;
                                    showModalBottomSheet<void>(
                                      context: context,
                                      backgroundColor: PulseColors.surface,
                                      builder: (_) => ListView(
                                        children: roster.map((r) {
                                          final entry = r as Map<String, dynamic>;
                                          return ListTile(
                                            title: Text(entry['email'] as String),
                                            subtitle:
                                                Text(entry['status'] as String),
                                            trailing: TextButton(
                                              onPressed: () async {
                                                await widget.api.markAttendance(
                                                  entry['id'] as String,
                                                  'attended',
                                                );
                                                if (context.mounted) {
                                                  Navigator.pop(context);
                                                }
                                              },
                                              child: const Text(
                                                'Mark Attended',
                                                style: TextStyle(
                                                  color: PulseColors.pink,
                                                ),
                                              ),
                                            ),
                                          );
                                        }).toList(),
                                      ),
                                    );
                                  },
                                ),
                              booking != null
                                  ? OutlinedButton(
                                      onPressed: () =>
                                          _cancel(booking['id'] as String),
                                      style: OutlinedButton.styleFrom(
                                        foregroundColor: Colors.redAccent,
                                        side: const BorderSide(
                                          color: Colors.redAccent,
                                        ),
                                      ),
                                      child: Text('Cancel (${booking['status']})'),
                                    )
                                  : ElevatedButton(
                                      onPressed: () => _book(cls['id'] as String),
                                      style: ElevatedButton.styleFrom(
                                        backgroundColor: PulseColors.pink,
                                        foregroundColor: Colors.white,
                                        shape: RoundedRectangleBorder(
                                          borderRadius:
                                              BorderRadius.circular(12),
                                        ),
                                      ),
                                      child: const Text('Book'),
                                    ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
