import { Response } from 'express';
import { Room } from '../models/Room';
import { Booking } from '../models/Booking';
import { RoomReview } from '../models/RoomReview';
import { ActivityLog } from '../models/ActivityLog';
import { AuthenticatedRequest } from '../middleware/auth';
import { uploadMultipleToCloudinary, deleteFromCloudinary, extractPublicIdFromUrl } from '../services/cloudinaryService';
import { logActivity } from '../services/activityLogService';

export class RoomController {
  // Get all rooms
  static async getAllRooms(req: any, res: Response) {
    try {
      const rooms = await Room.find({ isAvailable: true });

      const roomIds = rooms.map((room) => room._id);
      const ratingAggregates = await RoomReview.aggregate([
        { $match: { room: { $in: roomIds } } },
        {
          $group: {
            _id: '$room',
            averageRating: { $avg: '$rating' },
            reviewCount: { $sum: 1 },
          },
        },
      ]);

      const ratingsByRoomId = new Map<string, { averageRating: number; reviewCount: number }>();
      for (const agg of ratingAggregates) {
        ratingsByRoomId.set(String(agg._id), {
          averageRating: agg.averageRating,
          reviewCount: agg.reviewCount,
        });
      }

      const roomsWithRatings = rooms.map((room: any) => {
        const rating = ratingsByRoomId.get(String(room._id));
        const avg = rating?.averageRating ?? 0;
        const count = rating?.reviewCount ?? 0;
        return {
          ...room.toObject(),
          averageRating: Number(avg.toFixed ? avg.toFixed(1) : avg),
          reviewCount: count,
        };
      });

      res.json({ data: roomsWithRatings });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  }

  // Update room images (admin only) - uploads to Cloudinary
  static async updateRoomImages(req: AuthenticatedRequest, res: Response) {
    try {
      const payload = req.user!;
      if (!payload || payload.role === "user") {
        return res.status(403).json({ message: "Admin access required" });
      }

      const roomId = req.params.id;
      const files = req.files as Express.Multer.File[] | undefined;

      if (!files || files.length === 0) {
        return res.status(400).json({ message: "No images uploaded" });
      }

      const room = await Room.findById(roomId);
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }

      // Delete old images from Cloudinary if they exist
      const oldImages = (room as any).images || [];
      for (const oldImageUrl of oldImages) {
        if (oldImageUrl.includes('cloudinary.com')) {
          const publicId = extractPublicIdFromUrl(oldImageUrl);
          if (publicId) {
            try {
              await deleteFromCloudinary(publicId);
            } catch (err) {
              console.warn(`Failed to delete old image from Cloudinary: ${publicId}`, err);
            }
          }
        }
      }

      // Upload new images to Cloudinary
      const uploadResults = await uploadMultipleToCloudinary(
        files.map(f => ({ buffer: f.buffer }))
      );

      // Store the secure URLs
      const newImageUrls = uploadResults.map(r => r.secureUrl);
      (room as any).images = newImageUrls.slice(0, 5);
      room.updatedAt = new Date();

      const updatedRoom = await room.save();

      await logActivity(req, {
        action: 'update_room_images',
        resource: 'room',
        resourceId: roomId,
        details: { imageCount: newImageUrls.length }
      });

      return res.json({ message: "Room images updated", data: updatedRoom });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ message: "Server error" });
    }
  }

  // Get room availability for a specific date range or single date
  static async getRoomAvailability(req: any, res: Response) {
    try {
      const { startDate, endDate, date } = req.query;
      
      // Handle single date request
      if (date) {
        const targetDate = new Date(date as string);
        const start = new Date(targetDate);
        const end = new Date(targetDate);
        end.setDate(end.getDate() + 1); // Next day to check availability
        
        // Get all rooms
        const rooms = await Room.find({ isAvailable: true });

        // Get bookings that overlap with the target date
        const bookings = await Booking.find({
          status: { $in: ["confirmed", "checked-in"] },
          $or: [
            {
              checkInDate: { $lte: end },
              checkOutDate: { $gte: start }
            }
          ]
        }).populate("room", "roomNumber roomType").populate("user", "firstName lastName");

        // Create availability data for the specific date
        const availability = rooms.map(room => {
          const roomBookings = bookings.filter(booking => 
            (booking.room as any)._id.toString() === (room._id as any).toString()
          );

          const isAvailable = roomBookings.length === 0;
          const booking = roomBookings.length > 0 ? roomBookings[0] : null;

          return {
            roomNumber: room.roomNumber,
            roomType: room.roomType,
            isAvailable,
            booking: booking ? {
              guestName: `${(booking.user as any).firstName} ${(booking.user as any).lastName}`,
              status: booking.status,
              checkInDate: booking.checkInDate,
              checkOutDate: booking.checkOutDate
            } : null
          };
        });

        return res.json({ 
          success: true, 
          data: availability,
          date: targetDate.toISOString().split('T')[0]
        });
      }
      
      // Handle date range request (existing functionality)
      if (!startDate || !endDate) {
        return res.status(400).json({ message: "Start date and end date are required, or provide a single date parameter" });
      }

      const start = new Date(startDate as string);
      const end = new Date(endDate as string);

      // Get all rooms
      const rooms = await Room.find({ isAvailable: true });

      // Get bookings that overlap with the date range
      const bookings = await Booking.find({
        status: { $in: ["confirmed", "checked-in"] },
        $or: [
          {
            checkInDate: { $lte: end },
            checkOutDate: { $gte: start }
          }
        ]
      }).populate("room", "roomNumber roomType");

      // Create availability map
      const availability = rooms.map(room => {
        const roomBookings = bookings.filter(booking => 
          (booking.room as any)._id.toString() === (room._id as any).toString()
        );

        return {
          room: {
            _id: room._id,
            roomNumber: room.roomNumber,
            roomType: room.roomType,
            price: room.price,
            capacity: room.capacity,
            amenities: room.amenities,
            description: room.description
          },
          isAvailable: roomBookings.length === 0,
          bookings: roomBookings.map(booking => ({
            checkInDate: booking.checkInDate,
            checkOutDate: booking.checkOutDate,
            status: booking.status
          }))
        };
      });

      res.json({ data: availability });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  }

  // Get room availability calendar data
  static async getRoomCalendar(req: any, res: Response) {
    try {
      const { month, year } = req.query;
      
      if (!month || !year) {
        return res.status(400).json({ message: "Month and year are required" });
      }

      const monthNum = parseInt(month as string);
      const yearNum = parseInt(year as string);
      const startDate = new Date(yearNum, monthNum - 1, 1);
      const endDate = new Date(yearNum, monthNum, 0);

      // Get all rooms
      const rooms = await Room.find({ isAvailable: true });

      // Get bookings for the month
      const bookings = await Booking.find({
        status: { $in: ["confirmed", "checked-in"] },
        $or: [
          {
            checkInDate: { $lte: endDate },
            checkOutDate: { $gte: startDate }
          }
        ]
      }).populate("room", "roomNumber roomType");

      // Create calendar data
      const calendarData = [];
      const daysInMonth = endDate.getDate();

      for (let day = 1; day <= daysInMonth; day++) {
        const currentDate = new Date(yearNum, monthNum - 1, day);
        const dayData = {
          date: currentDate,
          day: day,
          rooms: rooms.map(room => {
            const roomBookings = bookings.filter(booking => 
              (booking.room as any)._id.toString() === (room._id as any).toString() &&
              currentDate >= new Date(booking.checkInDate) &&
              currentDate < new Date(booking.checkOutDate)
            );

            return {
              roomNumber: room.roomNumber,
              roomType: room.roomType,
              isAvailable: roomBookings.length === 0,
              booking: roomBookings.length > 0 ? roomBookings[0] : null
            };
          })
        };
        calendarData.push(dayData);
      }

      res.json({ data: calendarData });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  }

  // Create a new room (admin only)
  static async createRoom(req: AuthenticatedRequest, res: Response) {
    try {
      const payload = req.user!;
      
      if (payload.role === "user") {
        return res.status(403).json({ message: "Admin access required" });
      }

      const { 
        roomNumber, 
        roomType, 
        price, 
        capacity, 
        amenities, 
        description
      } = req.body as any;

      // Files come from multer (uploadRoomImages.array('images', 5))
      const files = (req.files as Express.Multer.File[] | undefined) || [];

      // Validate required fields
      if (!roomNumber || !roomType || !price || !capacity) {
        return res.status(400).json({ 
          message: "Room number, type, price, and capacity are required" 
        });
      }

      // Validate room type
      const validRoomTypes = ["Standard", "Deluxe", "Suite", "Presidential"];
      if (!validRoomTypes.includes(roomType)) {
        return res.status(400).json({ 
          message: "Invalid room type. Must be one of: " + validRoomTypes.join(", ") 
        });
      }

      // Check if room number already exists
      const existingRoom = await Room.findOne({ roomNumber });
      if (existingRoom) {
        return res.status(400).json({ message: "Room number already exists" });
      }

      // Coerce and validate price and capacity (multipart form sends strings)
      const priceNum = Number(price);
      const capacityNum = Number(capacity);

      if (!Number.isFinite(priceNum) || priceNum <= 0) {
        return res.status(400).json({ message: "Price must be greater than 0" });
      }

      if (!Number.isFinite(capacityNum) || capacityNum <= 0) {
        return res.status(400).json({ message: "Capacity must be greater than 0" });
      }

      // Upload images to Cloudinary if provided
      let imageUrls: string[] = [];
      if (files.length > 0) {
        const uploadResults = await uploadMultipleToCloudinary(
          files.map(f => ({ buffer: f.buffer }))
        );
        imageUrls = uploadResults.map(r => r.secureUrl).slice(0, 5);
      }

      // Parse amenities if it comes as a string in multipart
      let parsedAmenities: string[] = [];
      if (Array.isArray(amenities)) {
        parsedAmenities = amenities as string[];
      } else if (typeof amenities === 'string') {
        try {
          const maybeJson = JSON.parse(amenities);
          parsedAmenities = Array.isArray(maybeJson) ? maybeJson : String(amenities).split(',').map((a) => a.trim()).filter(Boolean);
        } catch {
          parsedAmenities = String(amenities).split(',').map((a) => a.trim()).filter(Boolean);
        }
      }

      // Create new room
      const newRoom = new Room({
        roomNumber,
        roomType,
        price: priceNum,
        capacity: capacityNum,
        amenities: parsedAmenities,
        description: description || "",
        images: imageUrls,
        isAvailable: true
      });

      const savedRoom = await newRoom.save();

      await logActivity(req, {
        action: 'create_room',
        resource: 'room',
        resourceId: (savedRoom._id as any).toString(),
        details: { roomNumber, roomType }
      });

      res.status(201).json({ 
        message: "Room created successfully", 
        data: savedRoom 
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  }

  // Update a room (admin only)
  static async updateRoom(req: AuthenticatedRequest, res: Response) {
    try {
      const payload = req.user!;
      
      if (payload.role === "user") {
        return res.status(403).json({ message: "Admin access required" });
      }

      const roomId = req.params.id;
      const { 
        roomNumber, 
        roomType, 
        price, 
        capacity, 
        amenities, 
        description, 
        images,
        isAvailable 
      } = req.body;

      const room = await Room.findById(roomId);
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }

      // Validate room type if provided
      if (roomType) {
        const validRoomTypes = ["Standard", "Deluxe", "Suite", "Presidential"];
        if (!validRoomTypes.includes(roomType)) {
          return res.status(400).json({ 
            message: "Invalid room type. Must be one of: " + validRoomTypes.join(", ") 
          });
        }
      }

      // Check if room number already exists (if changing room number)
      if (roomNumber && roomNumber !== room.roomNumber) {
        const existingRoom = await Room.findOne({ roomNumber });
        if (existingRoom) {
          return res.status(400).json({ message: "Room number already exists" });
        }
      }

      // Update room fields
      if (roomNumber) room.roomNumber = roomNumber;
      if (roomType) room.roomType = roomType;
      if (price !== undefined) {
        if (price <= 0) {
          return res.status(400).json({ message: "Price must be greater than 0" });
        }
        room.price = price;
      }
      if (capacity !== undefined) {
        if (capacity <= 0) {
          return res.status(400).json({ message: "Capacity must be greater than 0" });
        }
        room.capacity = capacity;
      }
      if (amenities !== undefined) room.amenities = amenities;
      if (description !== undefined) room.description = description;
      if (images !== undefined) room.images = images;
      if (isAvailable !== undefined) room.isAvailable = isAvailable;
      
      room.updatedAt = new Date();

      const updatedRoom = await room.save();

      await logActivity(req, {
        action: 'update_room',
        resource: 'room',
        resourceId: roomId,
        details: { roomNumber, roomType, price, capacity, amenities, description, images, isAvailable }
      });

      res.json({ 
        message: "Room updated successfully", 
        data: updatedRoom 
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  }

  // Delete a room (admin only)
  static async deleteRoom(req: AuthenticatedRequest, res: Response) {
    try {
      const payload = req.user!;
      
      if (payload.role === "user") {
        return res.status(403).json({ message: "Admin access required" });
      }

      const roomId = req.params.id;
      const room = await Room.findById(roomId);
      
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }

      // Check if room has any bookings
      const existingBookings = await Booking.find({ 
        room: roomId,
        status: { $in: ["confirmed", "checked-in"] }
      });

      if (existingBookings.length > 0) {
        return res.status(400).json({ 
          message: "Cannot delete room with active bookings. Please cancel bookings first." 
        });
      }

      await Room.findByIdAndDelete(roomId);

      await logActivity(req, {
        action: 'delete_room',
        resource: 'room',
        resourceId: roomId,
        details: { roomNumber: room.roomNumber }
      });

      res.json({ message: "Room deleted successfully" });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  }

  // Get all rooms (admin only - includes unavailable rooms)
  static async getAllRoomsAdmin(req: AuthenticatedRequest, res: Response) {
    try {
      const payload = req.user!;
      
      if (payload.role === "user") {
        return res.status(403).json({ message: "Admin access required" });
      }

      const rooms = await Room.find({}).sort({ roomNumber: 1 });
      res.json({ data: rooms });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  }

  // Get housekeeping overview (admin only)
  static async getHousekeepingOverview(req: AuthenticatedRequest, res: Response) {
    try {
      const payload = req.user!;
      if (payload.role === "user") {
        return res.status(403).json({ message: "Admin access required" });
      }

      const rooms = await Room.find({}).sort({ roomNumber: 1 });
      const summary = rooms.reduce(
        (acc: any, room: any) => {
          const status = room.housekeepingStatus || 'clean';
          acc.counts[status] = (acc.counts[status] || 0) + 1;
          return acc;
        },
        { counts: { clean: 0, dirty: 0, 'in-progress': 0 } }
      );

      res.json({ data: rooms, summary });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  }

  // Get housekeeping update history (admin only)
  static async getHousekeepingHistory(req: AuthenticatedRequest, res: Response) {
    try {
      const payload = req.user!;
      if (payload.role === "user") {
        return res.status(403).json({ message: "Admin access required" });
      }

      const { page = '1', limit = '20', roomId } = req.query as Record<string, string | undefined>;

      const pageNum = Math.max(parseInt(page, 10) || 1, 1);
      const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
      const skip = (pageNum - 1) * limitNum;

      const filter: any = { action: 'update_housekeeping' };
      if (roomId) {
        filter.resourceId = roomId;
      }

      const [items, total] = await Promise.all([
        ActivityLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limitNum).lean(),
        ActivityLog.countDocuments(filter),
      ]);

      return res.json({
        data: items,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          pages: Math.ceil(total / limitNum) || 1,
        },
      });
    } catch (err) {
      console.error('Housekeeping history fetch error:', err);
      return res.status(500).json({ message: 'Server error' });
    }
  }

  // Update housekeeping status for a room (admin only)
  static async updateHousekeepingStatus(req: AuthenticatedRequest, res: Response) {
    try {
      const payload = req.user!;
      if (payload.role === "user") {
        return res.status(403).json({ message: "Admin access required" });
      }

      const roomId = req.params.id;
      const { housekeepingStatus, assignedHousekeeper } = req.body as {
        housekeepingStatus?: 'clean' | 'dirty' | 'in-progress';
        assignedHousekeeper?: string;
      };

      if (housekeepingStatus === undefined && assignedHousekeeper === undefined) {
        return res.status(400).json({ message: "Provide housekeepingStatus or assignedHousekeeper" });
      }

      const room = await Room.findById(roomId);
      if (!room) {
        return res.status(404).json({ message: "Room not found" });
      }

      const previousStatus = (room as any).housekeepingStatus || 'clean';
      const previousAssignee = (room as any).assignedHousekeeper || '';

      const validStatuses = ['clean', 'dirty', 'in-progress'];
      if (
        housekeepingStatus !== undefined &&
        !validStatuses.includes(housekeepingStatus as any)
      ) {
        return res.status(400).json({ message: "Invalid housekeeping status" });
      }

      if (housekeepingStatus !== undefined) {
        (room as any).housekeepingStatus = housekeepingStatus;
        if (housekeepingStatus === 'clean') {
          (room as any).lastCleanedAt = new Date();
        }
      }
      if (assignedHousekeeper !== undefined) {
        (room as any).assignedHousekeeper = assignedHousekeeper;
      }
      room.updatedAt = new Date();

      const updated = await room.save();

      const currentStatus = (updated as any).housekeepingStatus || 'clean';
      const currentAssignee = (updated as any).assignedHousekeeper || '';
      const changedFields: string[] = [];
      if (previousStatus !== currentStatus) changedFields.push('housekeepingStatus');
      if (previousAssignee !== currentAssignee) changedFields.push('assignedHousekeeper');

      await logActivity(req, {
        action: 'update_housekeeping',
        resource: 'housekeeping',
        resourceId: roomId,
        details: {
          roomNumber: (updated as any).roomNumber,
          previous: {
            housekeepingStatus: previousStatus,
            assignedHousekeeper: previousAssignee,
          },
          current: {
            housekeepingStatus: currentStatus,
            assignedHousekeeper: currentAssignee,
          },
          changedFields,
        },
      });
      res.json({ message: "Housekeeping status updated", data: updated });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  }

  // Create sample rooms (admin only)
  static async createSampleRooms(req: AuthenticatedRequest, res: Response) {
    try {
      const payload = req.user!;
      
      if (payload.role === "user") {
        return res.status(403).json({ message: "Admin access required" });
      }

      const sampleRooms = [
        {
          roomNumber: "101",
          roomType: "Standard",
          price: 100,
          capacity: 2,
          amenities: ["WiFi", "TV", "Air Conditioning"],
          description: "Comfortable standard room with basic amenities"
        },
        {
          roomNumber: "201",
          roomType: "Deluxe",
          price: 150,
          capacity: 3,
          amenities: ["WiFi", "TV", "Air Conditioning", "Mini Bar", "Balcony"],
          description: "Spacious deluxe room with premium amenities"
        },
        {
          roomNumber: "301",
          roomType: "Suite",
          price: 250,
          capacity: 4,
          amenities: ["WiFi", "TV", "Air Conditioning", "Mini Bar", "Balcony", "Jacuzzi"],
          description: "Luxurious suite with all premium amenities"
        },
        {
          roomNumber: "401",
          roomType: "Presidential",
          price: 500,
          capacity: 6,
          amenities: ["WiFi", "TV", "Air Conditioning", "Mini Bar", "Balcony", "Jacuzzi", "Butler Service"],
          description: "Presidential suite with exclusive amenities and services"
        }
      ];

      const createdRooms = await Room.insertMany(sampleRooms);
      await logActivity(req, {
        action: 'create_sample_rooms',
        resource: 'room',
        details: { count: createdRooms.length }
      });
      res.status(201).json({ 
        message: "Sample rooms created successfully", 
        data: createdRooms 
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Server error" });
    }
  }
}
