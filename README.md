# # Night Shift Safety Band
 
A smart wearable device that detects falls, unconsciousness, and electric shock in night-shift workers, then automatically alerts emergency contacts with GPS location.
 
## Problem Statement
 
Night-shift workers face 30% higher injury rates due to fatigue, with limited help available when accidents occur. National data shows 24,000+ fall deaths and 12,971 electrocution deaths annually in India alone.
 
## Key Features
 
1. **Fall Detection**: Monitors sudden impact followed by stillness using motion sensors
2. **Unconsciousness Detection**: Combines abnormal heart rate with no movement
3. **Electric Shock Detection**: Detects violent jerks with heart rate spikes
4. **10-Second Cancel Window**: Worker can press button to cancel false alarms
5. **Automatic Escalation**: Alerts first contact, then second if no response
6. **Ambulance Connection**: Sends location to nearest ambulance service
7. **Manual SOS Button**: Worker can manually trigger help
 
## How It Works
 
1. Continuously monitors motion, heart rate, and GPS
2. Detects three events: fall (impact + stillness), unconsciousness (no movement + abnormal pulse), or electric shock (violent jerk + heart rate spike)
3. Vibrates for 10 seconds to give worker chance to cancel
4. If unanswered, escalates to first contact → second contact → ambulance → hospital
5. Sends live GPS location to emergency services
 
## Components Used
 
- ESP32 (main controller)
- MPU6050 (accelerometer/gyroscope)
- MAX30102 (heart rate sensor)
- NEO-6M GPS (location tracking)
- Vibration motor
- Push button
- Li-ion battery with charging module
 
## Why This Solution?
 
- Detects multiple emergency types simultaneously
- Gives worker 10 seconds to cancel false alarms
- Full chain from worker to hospital
- Low-cost (~2,000-3,000 INR) prototype
- Solves critical safety gap for night-shift workers
 
## Simulation Results
 
- ESP32 successfully connected to MPU6050 sensor (simulation)
- Sensor detects stillness vs motion accurately
- Fall detection logic being tested in simulation
 
## Next Steps
 
- Build physical prototype with actual hardware
- Test vibration motor and cancel button functionality
- Implement cloud alert system with GPS location
- Test with real fall scenarios and false alarm prevention
 
## References
 
- OSHA worker fatigue guidelines
- NIOSH (CDC) shiftwork safety
- NCRB India 2022 accident statistics
- National Safety Council fatigue data
