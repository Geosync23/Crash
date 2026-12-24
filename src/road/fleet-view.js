/* Draws the Highway vehicles. First stand-in: the interface without a picture yet.
     V.set(slot, spec)                     put a vehicle into a slot; spec = null empties it
     V.pose(slot, cagePoints, partsOn, panesOn, lights, soot)
         cagePoints  Float32Array(3 n), world metres, same order as spec.cage.p
         partsOn     per part: 1 in place, 0 gone or loose (then draw it with V.free), between: hanging open, 0.01 widest
         panesOn     per pane: 1 whole, 0.5 crazed, 0 gone
         lights      bits: 1 head, 2 brake, 4 left indicator, 8 right indicator, 16 reverse, 32 beacons, 64 tail lamps
         soot        0..1
     V.wheels(slot, i, matrix)             hub matrix of wheel i (Matrix4 or 16 numbers), axle along z; loose wheels too
     V.free(slot, partIndex, matrix)       a loose part: matrix places its centre part.c, axes as in the vehicle
     V.person(slot, seatIndex, matrices)   ten matrices in the order of figure(seat).parts, or null: back in the seat
     V.sync(camera, dt)                    once per frame, after all of the above */
export class FleetView { set() {} pose() {} wheels() {} free() {} person() {} sync() {} dispose() {} }
