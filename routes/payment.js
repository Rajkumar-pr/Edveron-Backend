const express = require("express");
const jwt = require("jsonwebtoken");
const axios = require("axios");
const Order = require("../model/Order");
const OrderStatus = require("../model/OrderStatus");
const WebhookLog = require("../model/Webhooklog");
const auth = require("../controller/orderController");
const router = express.Router();


router.post("/create-payment",auth, async (req, res) => {
  try {
    const { school_id, order_amount, callback_url } = req.body;

    // 1. Validate request
    if (!school_id || !order_amount || !callback_url) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    // 2. Save local order in MongoDB
    const order = await new Order({ school_id }).save();

    // 3. Sign payload with PG_SECRET
    const signPayload = { school_id, amount: order_amount, callback_url };
    const sign = jwt.sign(signPayload, process.env.PG_SECRET);

    // 4. Call external Payment Gateway API
    const response = await axios.post(
      "https://dev-vanilla.edviron.com/erp/create-collect-request",
      { school_id, amount: order_amount, callback_url, sign },
      { headers: { Authorization: `Bearer ${process.env.API_KEY}` } }
    );

    // 5. Extract response values
    const { collect_request_id, collect_request_url } = response.data || {};

    if (!collect_request_id) {
      throw new Error("Missing collect_request_id in gateway response");
    }

    // 6. Save OrderStatus in DB with "pending"
    await new OrderStatus({
      collect_id: collect_request_id,
      local_order_id: order._id,
      order_amount,
      transaction_amount: 0,
      status: "pending",
    }).save();

    // 7. Send response to frontend
    res.status(200).json({
      message: "Payment URL sent successfully",
      data: { collect_request_id, collect_request_url },
    });

  } catch (err) {
    console.error("Create Payment Error:", err.response?.data || err.message);
    res.status(500).json({ error: "Payment creation failed" });
  }
});



// routes/order.js








router.get("/transactions",  async (req, res) => {
  try {
    const data = await Order.aggregate([
      {
        $lookup: {
          from: "orderstatuses",
          localField: "_id",
          foreignField: "collect_id",
          as: "status_info",
        },
      },
      { $unwind: "$status_info" },
      {
        $project: {
          collect_id: "$_id",
          school_id: 1,
          gateway: "$gateway_name",
          order_amount: "$status_info.order_amount",
          transaction_amount: "$status_info.transaction_amount",
          status: "$status_info.status",
          custom_order_id: "$student_info.id",
        },
      },
    ]);
    res.json(data);
  } catch (err) {
    console.error("Get Transactions Error:", err.message);
    res.status(500).json({ error: "Failed to fetch transactions" });
  }
});
router.get("/transactions1", auth, async (req, res) => {
  try {
    let { page, limit, status } = req.query;

    // Default to page 1 and limit 10 if not provided
    page = parseInt(page) || 1;
    limit = parseInt(limit) || 10;

    // Use a match stage for pre-filtering (if any Order-specific filters were needed)
    const matchStage = {};

    // Build the aggregation pipeline
    const pipeline = [
      // Step 1: Filter on the Order collection (if needed)
      { $match: matchStage },
      // Step 2: Join with the orderstatuses collection
      {
        $lookup: {
          from: "orderstatuses",
          localField: "_id",
          foreignField: "collect_id",
          as: "status_info",
        },
      },
      // Step 3: Deconstruct the status_info array. This is crucial for filtering on joined data.
      { $unwind: "$status_info" },
      // Step 4: Add the status filter on the joined data. This filter is now dynamic.
      {
        $match: {
          // If the status parameter exists and is not "all", apply the filter.
          ...(status && status !== "all" && { "status_info.status": status }),
        },
      },
      // Step 5: Use $facet to get both the total count and the paginated data in a single pipeline.
      {
        $facet: {
          // Sub-pipeline to get the total count
          totalDocs: [
            {
              $count: "count",
            },
          ],
          // Sub-pipeline for pagination and data projection
          transactions: [
            { $skip: (page - 1) * limit },
            { $limit: limit },
            {
              $project: {
                _id: 0, // Exclude the original _id field
                collect_id: "$_id",
                school_id: 1,
                gateway: "$status_info.gateway",
                order_amount: "$status_info.order_amount",
                transaction_amount: "$status_info.transaction_amount",
                status: "$status_info.status",
                custom_order_id: "$status_info.custom_order_id",
                payment_time: "$status_info.payment_time",
              },
            },
          ],
        },
      },
    ];

    const result = await Order.aggregate(pipeline);

    // Step 6: Extract the data and total count from the facet result
    const transactions = result[0].transactions;
    const totalDocs = result[0].totalDocs.length > 0 ? result[0].totalDocs[0].count : 0;
    const totalPages = Math.ceil(totalDocs / limit);

    res.json({
      data: transactions,
      totalDocs,
      totalPages,
      currentPage: page,
    });
  } catch (err) {
    console.error("Get Transactions Error:", err.message);
    res.status(500).json({ error: "Failed to fetch transactions" });
  }
});
router.get("/transactions1", auth, async (req, res) => {
  try {
    let { page, limit, status, schoolId } = req.query;

    page = parseInt(page) || 1;
    limit = parseInt(limit) || 10;

    // The initial match stage for fields in the Order collection
    const orderMatchStage = {};
    if (schoolId) {
      orderMatchStage.school_id = schoolId;
    }

    const pipeline = [
      // Step 1: Filter documents based on schoolId before the lookup
      { $match: orderMatchStage },
      // Step 2: Join with the orderstatuses collection
      {
        $lookup: {
          from: "orderstatuses",
          localField: "_id",
          foreignField: "collect_id",
          as: "status_info",
        },
      },
      // Step 3: Deconstruct the status_info array
      { $unwind: "$status_info" },
      // Step 4: Filter based on the status field from the joined collection
      {
        $match: {
          ...(status && status !== "all" && { "status_info.status": status }),
        },
      },
      // Step 5: Get both the total count and the paginated data
      {
        $facet: {
          totalDocs: [
            {
              $count: "count",
            },
          ],
          transactions: [
            { $skip: (page - 1) * limit },
            { $limit: limit },
            {
              $project: {
                _id: 0,
                collect_id: "$_id",
                school_id: 1,
                gateway: "$status_info.gateway",
                order_amount: "$status_info.order_amount",
                transaction_amount: "$status_info.transaction_amount",
                status: "$status_info.status",
                custom_order_id: "$status_info.custom_order_id",
                payment_time: "$status_info.payment_time",
              },
            },
          ],
        },
      },
    ];

    const result = await Order.aggregate(pipeline);

    const transactions = result[0].transactions;
    const totalDocs = result[0].totalDocs.length > 0 ? result[0].totalDocs[0].count : 0;
    const totalPages = Math.ceil(totalDocs / limit);

    res.json({
      data: transactions,
      totalDocs,
      totalPages,
      currentPage: page,
    });
  } catch (err) {
    console.error("Get Transactions Error:", err.message);
    res.status(500).json({ error: "Failed to fetch transactions" });
  }
});
router.get("/payment-status/:collectId",auth, async (req, res) => {
  try {
    const { collectId } = req.params;
    const { school_id } = req.query;

    // 1. Validate request
    if (!collectId || !school_id) {
      return res.status(400).json({ message: "Missing collectId or school_id" });
    }

    // 2. Sign payload for PG
    const signPayload = { school_id, collect_request_id: collectId };
    const sign = jwt.sign(signPayload, process.env.PG_SECRET);

    // 3. Call Payment Gateway
    const response = await axios.get(
      `https://dev-vanilla.edviron.com/erp/collect-request/${collectId}`,
      {
        params: { school_id, sign },
        headers: { Authorization: `Bearer ${process.env.API_KEY}` },
      }
    );

    const pgData = response.data;

    // 4. Update DB if successful


    // 5. Send response back
   return res.status(200).json(pgData);
  } catch (err) {
    console.error("Status Error:", err.response?.data || err.message);
   return res.status(500).json({
      message: "Failed to fetch status",
      error: err.response?.data || err.message,
    });
  }
});



router.get("/transaction-status/:custom_order_id", auth, async (req, res) => {
  try {
    const { custom_order_id } = req.params;

    const transaction = await Order.aggregate([
      { $match: { "student_info.id": custom_order_id } },
      {
        $lookup: {
          from: "orderstatuses",
          localField: "_id",
          foreignField: "collect_id",
          as: "status_info",
        },
      },
      { $unwind: "$status_info" },
      {
        $project: {
          collect_id: "$_id",
          school_id: 1,
          status: "$status_info.status",
          transaction_amount: "$status_info.transaction_amount",
        },
      },
    ]);

    if (!transaction.length) return res.status(404).json({ message: "Not found" });

    res.json(transaction[0]);
  } catch (err) {
    console.error("Check Transaction Status Error:", err.message);
    res.status(500).json({ error: "Failed to check transaction status" });
  }
});

module.exports = router;
