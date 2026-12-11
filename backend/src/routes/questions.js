const express = require('express');
const { body, validationResult, query } = require('express-validator');
const prisma = require('../prismaClient');
const { requireAuth } = require('../middleware/auth');
const { MODULES, requireRoleOrPermission } = require('../utils/permissions');

const router = express.Router();
router.use(requireAuth);
// ADMIN and TEACHER always pass; anyone else needs the QUESTION_BANK module.
router.use(requireRoleOrPermission(['ADMIN', 'TEACHER'], MODULES.QUESTION_BANK));

// ---------- Validation helpers ----------

function clean(obj) {
  const out = { ...obj };
  for (const [k, v] of Object.entries(out)) {
    if (v === '' || v === undefined) delete out[k];
  }
  return out;
}

const questionTypeEnum = ['MCQ_SINGLE', 'MCQ_MULTIPLE', 'SHORT_ANSWER', 'LONG_ANSWER', 'TRUE_FALSE', 'FILL_BLANKS', 'MATCH_THE_FOLLOWING', 'CASE_STUDY'];
const difficultyEnum = ['EASY', 'MEDIUM', 'HARD'];
const bloomEnum = ['REMEMBER', 'UNDERSTAND', 'APPLY', 'ANALYZE', 'EVALUATE', 'CREATE'];
const blueprintCategoryEnum = ['FBISE', 'CUSTOM', 'UNIT_TEST', 'MID_TERM', 'FINAL'];
const paperStatusEnum = ['DRAFT', 'FINALIZED', 'PRINTED'];

// ---------- SUBJECTS (Class + Subject) ----------

// GET /questions/subjects?classId=1
router.get('/subjects', async (req, res, next) => {
  try {
    const { classId } = req.query;
    const where = classId ? { classId: Number(classId) } : {};
    const subjects = await prisma.subject.findMany({
      where,
      include: { chapters: { orderBy: { order: 'asc' } } },
      orderBy: { name: 'asc' },
    });
    res.json(subjects);
  } catch (err) {
    next(err);
  }
});

// POST /questions/subjects
router.post('/subjects', [
  body('classId').isInt({ min: 1 }),
  body('name').trim().notEmpty(),
  body('code').optional().trim(),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const subject = await prisma.subject.create({
      data: {
        classId: Number(req.body.classId),
        name: req.body.name.trim(),
        code: req.body.code?.trim() || null,
      },
    });
    res.status(201).json(subject);
  } catch (err) {
    next(err);
  }
});

// PUT /questions/subjects/:id
router.put('/subjects/:id', [
  body('name').optional().trim().notEmpty(),
  body('code').optional().trim(),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const subject = await prisma.subject.update({
      where: { id: Number(req.params.id) },
      data: clean(req.body),
    });
    res.json(subject);
  } catch (err) {
    next(err);
  }
});

// DELETE /questions/subjects/:id
router.delete('/subjects/:id', async (req, res, next) => {
  try {
    await prisma.subject.delete({ where: { id: Number(req.params.id) } });
    res.json({ message: 'Subject deleted' });
  } catch (err) {
    if (err.code === 'P2003') {
      return res.status(409).json({ error: 'Cannot delete: chapters or blueprints reference this subject.' });
    }
    next(err);
  }
});

// ---------- CHAPTERS ----------

// GET /questions/chapters?subjectId=1
router.get('/chapters', async (req, res, next) => {
  try {
    const { subjectId } = req.query;
    const where = subjectId ? { subjectId: Number(subjectId) } : {};
    const chapters = await prisma.chapter.findMany({
      where,
      include: { _count: { select: { questions: true } } },
      orderBy: { order: 'asc' },
    });
    res.json(chapters);
  } catch (err) {
    next(err);
  }
});

// POST /questions/chapters
router.post('/chapters', [
  body('subjectId').isInt({ min: 1 }),
  body('name').trim().notEmpty(),
  body('order').optional().isInt({ min: 0 }),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const chapter = await prisma.chapter.create({
      data: {
        subjectId: Number(req.body.subjectId),
        name: req.body.name.trim(),
        order: Number(req.body.order) || 0,
      },
    });
    res.status(201).json(chapter);
  } catch (err) {
    next(err);
  }
});

// PUT /questions/chapters/:id
router.put('/chapters/:id', [
  body('name').optional().trim().notEmpty(),
  body('order').optional().isInt({ min: 0 }),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const chapter = await prisma.chapter.update({
      where: { id: Number(req.params.id) },
      data: clean(req.body),
    });
    res.json(chapter);
  } catch (err) {
    next(err);
  }
});

// DELETE /questions/chapters/:id
router.delete('/chapters/:id', async (req, res, next) => {
  try {
    await prisma.chapter.delete({ where: { id: Number(req.params.id) } });
    res.json({ message: 'Chapter deleted' });
  } catch (err) {
    if (err.code === 'P2003') {
      return res.status(409).json({ error: 'Cannot delete: questions or blueprint items reference this chapter.' });
    }
    next(err);
  }
});

// ---------- QUESTIONS ----------

// GET /questions?chapterId=1&type=MCQ_SINGLE&difficulty=EASY&page=1&pageSize=50
router.get('/', async (req, res, next) => {
  try {
    const {
      chapterId, subjectId, classId, type, difficulty, bloomLevel,
      search, tags, page = 1, pageSize = 50,
    } = req.query;

    const where = {};

    if (chapterId) where.chapterId = Number(chapterId);
    if (type) where.type = type;
    if (difficulty) where.difficulty = difficulty;
    if (bloomLevel) where.bloomLevel = bloomLevel;

    // Search in question text or answer key
    if (search) {
      where.OR = [
        { text: { contains: search, mode: 'insensitive' } },
        { answerKey: { contains: search, mode: 'insensitive' } },
      ];
    }

    // Tags: simple comma-separated contains match
    if (tags) {
      const tagList = tags.split(',').map(t => t.trim()).filter(Boolean);
      if (tagList.length) {
        where.tags = { contains: tagList[0] }; // simplified; use full-text search for production
      }
    }

    // Filter by subject/class via chapter relation
    if (subjectId || classId) {
      where.chapter = {};
      if (subjectId) where.chapter.subjectId = Number(subjectId);
      if (classId) where.chapter.subject = { classId: Number(classId) };
    }

    const take = Math.min(Number(pageSize), 100);
    const skip = (Number(page) - 1) * take;

    const [questions, total] = await Promise.all([
      prisma.question.findMany({
        where,
        include: {
          chapter: { include: { subject: { include: { class: true } } } },
          createdBy: { select: { id: true, name: true } },
          _count: { select: { paperQuestions: true } },
        },
        orderBy: [{ chapter: { order: 'asc' } }, { id: 'desc' }],
        skip,
        take,
      }),
      prisma.question.count({ where }),
    ]);

    res.json({ questions, total, page: Number(page), pageSize: take });
  } catch (err) {
    next(err);
  }
});

// POST /questions - create single question
const createQuestionValidation = [
  body('chapterId').isInt({ min: 1 }),
  body('type').isIn(questionTypeEnum),
  body('text').trim().notEmpty(),
  body('content').optional().trim(),
  body('answerKey').optional().trim(),
  body('marks').optional().isInt({ min: 1, max: 20 }),
  body('difficulty').optional().isIn(difficultyEnum),
  body('bloomLevel').optional().isIn(bloomEnum),
  body('tags').optional().trim(),
  body('partialCredit').optional().isBoolean(),
];

router.post('/', createQuestionValidation, async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const d = clean(req.body);
    const chapter = await prisma.chapter.findUnique({ where: { id: Number(d.chapterId) } });
    if (!chapter) return res.status(404).json({ error: 'Chapter not found' });

    const question = await prisma.question.create({
      data: {
        chapterId: chapter.id,
        type: d.type,
        text: d.text,
        content: d.content || null,
        answerKey: d.answerKey || null,
        marks: Number(d.marks) || 1,
        difficulty: d.difficulty || 'MEDIUM',
        bloomLevel: d.bloomLevel || null,
        tags: d.tags || null,
        partialCredit: d.partialCredit || false,
        createdById: req.user.id, // from auth middleware
      },
      include: { chapter: { include: { subject: true } } },
    });
    res.status(201).json(question);
  } catch (err) {
    next(err);
  }
});

// POST /questions/bulk - bulk create questions (for import)
router.post('/bulk', [
  body('questions').isArray({ min: 1 }),
  body('questions.*.chapterId').isInt({ min: 1 }),
  body('questions.*.type').isIn(questionTypeEnum),
  body('questions.*.text').trim().notEmpty(),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const results = { created: 0, failed: 0, errors: [] };

    for (let i = 0; i < req.body.questions.length; i++) {
      const q = req.body.questions[i];
      try {
        const chapter = await prisma.chapter.findUnique({ where: { id: Number(q.chapterId) } });
        if (!chapter) throw new Error('Chapter not found');

        await prisma.question.create({
          data: {
            chapterId: chapter.id,
            type: q.type,
            text: q.text.trim(),
            content: q.content?.trim() || null,
            answerKey: q.answerKey?.trim() || null,
            marks: Number(q.marks) || 1,
            difficulty: q.difficulty || 'MEDIUM',
            bloomLevel: q.bloomLevel || null,
            tags: q.tags?.trim() || null,
            partialCredit: q.partialCredit || false,
            createdById: req.user.id,
          },
        });
        results.created++;
      } catch (err) {
        results.failed++;
        results.errors.push({ index: i, message: err.message });
      }
    }

    res.json(results);
  } catch (err) {
    next(err);
  }
});

// PUT /questions/:id
router.put('/:id', [
  body('type').optional().isIn(questionTypeEnum),
  body('text').optional().trim().notEmpty(),
  body('content').optional().trim(),
  body('answerKey').optional().trim(),
  body('marks').optional().isInt({ min: 1, max: 20 }),
  body('difficulty').optional().isIn(difficultyEnum),
  body('bloomLevel').optional().isIn(bloomEnum),
  body('tags').optional().trim(),
  body('partialCredit').optional().isBoolean(),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const question = await prisma.question.update({
      where: { id: Number(req.params.id) },
      data: clean(req.body),
    });
    res.json(question);
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Question not found' });
    next(err);
  }
});

// DELETE /questions/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const question = await prisma.question.findUnique({ where: { id: Number(req.params.id) } });
    if (!question) return res.status(404).json({ error: 'Question not found' });

    // Check if question is used in any generated paper
    const usage = await prisma.paperQuestion.count({ where: { questionId: question.id } });
    if (usage > 0) {
      return res.status(409).json({
        error: `This question is used in ${usage} generated paper(s). Remove it from those papers first.`,
      });
    }

    await prisma.question.delete({ where: { id: question.id } });
    res.json({ message: 'Question deleted' });
  } catch (err) {
    next(err);
  }
});

// ---------- BLUEPRINTS (Paper Specifications) ----------

// GET /questions/blueprints?classId=1&subjectId=1
router.get('/blueprints', async (req, res, next) => {
  try {
    const { classId, subjectId, category } = req.query;
    const where = {};
    if (classId) where.classId = Number(classId);
    if (subjectId) where.subjectId = Number(subjectId);
    if (category) where.category = category;

    const blueprints = await prisma.blueprint.findMany({
      where,
      include: {
        items: { include: { chapter: true } },
        class: true,
        subject: true,
        createdBy: { select: { id: true, name: true } },
        _count: { select: { papers: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    res.json(blueprints);
  } catch (err) {
    next(err);
  }
});

// GET /questions/blueprints/:id
router.get('/blueprints/:id', async (req, res, next) => {
  try {
    const blueprint = await prisma.blueprint.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        items: { include: { chapter: true } },
        class: true,
        subject: true,
        createdBy: { select: { id: true, name: true } },
        papers: { orderBy: { setLabel: 'asc' } },
      },
    });
    if (!blueprint) return res.status(404).json({ error: 'Blueprint not found' });
    res.json(blueprint);
  } catch (err) {
    next(err);
  }
});

// POST /questions/blueprints
const createBlueprintValidation = [
  body('classId').isInt({ min: 1 }),
  body('subjectId').isInt({ min: 1 }),
  body('name').trim().notEmpty(),
  body('category').isIn(blueprintCategoryEnum),
  body('totalMarks').isInt({ min: 1 }),
  body('duration').isInt({ min: 1 }),
  body('instructions').optional().trim(),
  body('items').isArray({ min: 1 }),
  body('items.*.chapterId').isInt({ min: 1 }),
  body('items.*.count').isInt({ min: 1 }),
  body('items.*.questionType').optional().isIn(questionTypeEnum),
  body('items.*.difficulty').optional().isIn(difficultyEnum),
  body('items.*.marks').optional().isInt({ min: 1, max: 20 }),
];

router.post('/blueprints', createBlueprintValidation, async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const d = clean(req.body);
    const cls = await prisma.class.findUnique({ where: { id: Number(d.classId) } });
    const subj = await prisma.subject.findUnique({ where: { id: Number(d.subjectId) } });
    if (!cls || !subj) return res.status(404).json({ error: 'Class or Subject not found' });

    const blueprint = await prisma.blueprint.create({
      data: {
        classId: cls.id,
        subjectId: subj.id,
        name: d.name.trim(),
        category: d.category,
        totalMarks: Number(d.totalMarks),
        duration: Number(d.duration),
        instructions: d.instructions?.trim() || null,
        createdById: req.user.id,
        items: {
          create: d.items.map(item => ({
            chapterId: Number(item.chapterId),
            questionType: item.questionType || null,
            difficulty: item.difficulty || null,
            marks: item.marks ? Number(item.marks) : null,
            count: Number(item.count),
          })),
        },
      },
      include: { items: { include: { chapter: true } } },
    });
    res.status(201).json(blueprint);
  } catch (err) {
    next(err);
  }
});

// PUT /questions/blueprints/:id
router.put('/blueprints/:id', [
  body('name').optional().trim().notEmpty(),
  body('category').optional().isIn(blueprintCategoryEnum),
  body('totalMarks').optional().isInt({ min: 1 }),
  body('duration').optional().isInt({ min: 1 }),
  body('instructions').optional().trim(),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const blueprint = await prisma.blueprint.update({
      where: { id: Number(req.params.id) },
      data: clean(req.body),
      include: { items: { include: { chapter: true } } },
    });
    res.json(blueprint);
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Blueprint not found' });
    next(err);
  }
});

// PUT /questions/blueprints/:id/items - replace all items
router.put('/blueprints/:id/items', [
  body('items').isArray({ min: 1 }),
  body('items.*.chapterId').isInt({ min: 1 }),
  body('items.*.count').isInt({ min: 1 }),
  body('items.*.questionType').optional().isIn(questionTypeEnum),
  body('items.*.difficulty').optional().isIn(difficultyEnum),
  body('items.*.marks').optional().isInt({ min: 1, max: 20 }),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const blueprintId = Number(req.params.id);
    await prisma.$transaction(async (tx) => {
      await tx.blueprintItem.deleteMany({ where: { blueprintId } });
      await tx.blueprintItem.createMany({
        data: req.body.items.map(item => ({
          blueprintId,
          chapterId: Number(item.chapterId),
          questionType: item.questionType || null,
          difficulty: item.difficulty || null,
          marks: item.marks ? Number(item.marks) : null,
          count: Number(item.count),
        })),
      });
    });
    const blueprint = await prisma.blueprint.findUnique({
      where: { id: blueprintId },
      include: { items: { include: { chapter: true } } },
    });
    res.json(blueprint);
  } catch (err) {
    next(err);
  }
});

// DELETE /questions/blueprints/:id
router.delete('/blueprints/:id', async (req, res, next) => {
  try {
    await prisma.blueprint.delete({ where: { id: Number(req.params.id) } });
    res.json({ message: 'Blueprint deleted' });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Blueprint not found' });
    if (err.code === 'P2003') return res.status(409).json({ error: 'Cannot delete: generated papers reference this blueprint.' });
    next(err);
  }
});

// ---------- PAPER GENERATION ----------

// POST /questions/blueprints/:id/generate - generate paper(s) from blueprint
// Body: { sets: ["A", "B", "C"], shuffle: true, seed?: number }
router.post('/blueprints/:id/generate', [
  body('sets').isArray({ min: 1, max: 10 }),
  body('sets.*').isString().notEmpty(),
  body('shuffle').optional().isBoolean(),
  body('seed').optional().isInt({ min: 0 }),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const blueprintId = Number(req.params.id);
    const { sets, shuffle = true, seed } = req.body;

    const blueprint = await prisma.blueprint.findUnique({
      where: { id: blueprintId },
      include: { items: { include: { chapter: true } } },
    });
    if (!blueprint) return res.status(404).json({ error: 'Blueprint not found' });

    // Set deterministic random if seed provided
    let rng = Math.random;
    if (seed !== undefined) {
      let s = seed;
      rng = () => {
        s = (s * 1664525 + 1013904223) % 4294967296;
        return s / 4294967296;
      };
    }

    const papers = [];

    for (const setLabel of sets) {
      // Check if set already exists
      const existing = await prisma.generatedPaper.findUnique({
        where: { blueprintId_setLabel: { blueprintId, setLabel } },
      });
      if (existing) {
        papers.push({ setLabel, error: 'Set already exists', paper: existing });
        continue;
      }

      const allQuestions = [];

      // For each blueprint item, fetch matching questions and randomly select
      for (const item of blueprint.items) {
        const where = { chapterId: item.chapterId };
        if (item.questionType) where.type = item.questionType;
        if (item.difficulty) where.difficulty = item.difficulty;
        if (item.marks) where.marks = item.marks;

        const available = await prisma.question.findMany({ where });
        if (available.length < item.count) {
          // Not enough questions — include what we have
          console.warn(`Blueprint item ${item.id}: only ${available.length} questions available, need ${item.count}`);
        }

        // Shuffle and pick
        const shuffled = [...available].sort(() => rng() - 0.5);
        const picked = shuffled.slice(0, item.count);
        allQuestions.push(...picked.map(q => ({ questionId: q.id, allocatedMarks: item.marks || q.marks })));
      }

      if (allQuestions.length === 0) {
        papers.push({ setLabel, error: 'No questions matched the blueprint criteria' });
        continue;
      }

      // Shuffle final order if requested
      if (shuffle) {
        allQuestions.sort(() => rng() - 0.5);
      }

      // Create the generated paper
      const paper = await prisma.generatedPaper.create({
        data: {
          blueprintId,
          setLabel,
          title: `${blueprint.name} — Set ${setLabel}`,
          status: 'DRAFT',
          createdById: req.user.id,
          questions: {
            create: allQuestions.map((q, idx) => ({
              questionId: q.questionId,
              order: idx + 1,
              allocatedMarks: q.allocatedMarks,
              // For MCQ: shuffle option order for this paper
              shuffledOptions: questionTypeEnum.includes('MCQ') ? null : null, // will set below
            })),
          },
        },
        include: { questions: { include: { question: true } } },
      });

      // For MCQ questions, generate shuffled option orders
      if (shuffle) {
        for (const pq of paper.questions) {
          const q = pq.question;
          if (['MCQ_SINGLE', 'MCQ_MULTIPLE'].includes(q.type) && q.content) {
            try {
              const content = JSON.parse(q.content);
              if (Array.isArray(content)) {
                const optionIds = content.map((_, i) => String.fromCharCode(65 + i)); // A, B, C, D...
                const shuffled = [...optionIds].sort(() => rng() - 0.5);
                await prisma.paperQuestion.update({
                  where: { id: pq.id },
                  data: { shuffledOptions: JSON.stringify(shuffled) },
                });
              }
            } catch (e) {
              // ignore parsing errors
            }
          }
        }
      }

      papers.push({ setLabel, paper });
    }

    res.json({ blueprintId, papers });
  } catch (err) {
    next(err);
  }
});

// GET /questions/papers?blueprintId=1
router.get('/papers', async (req, res, next) => {
  try {
    const { blueprintId, status } = req.query;
    const where = {};
    if (blueprintId) where.blueprintId = Number(blueprintId);
    if (status) where.status = status;

    const papers = await prisma.generatedPaper.findMany({
      where,
      include: {
        blueprint: { include: { class: true, subject: true } },
        createdBy: { select: { id: true, name: true } },
        _count: { select: { questions: true } },
      },
      orderBy: [{ blueprintId: 'asc' }, { setLabel: 'asc' }],
    });
    res.json(papers);
  } catch (err) {
    next(err);
  }
});

// GET /questions/papers/:id - full paper with questions
router.get('/papers/:id', async (req, res, next) => {
  try {
    const paper = await prisma.generatedPaper.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        blueprint: { include: { class: true, subject: true, items: { include: { chapter: true } } } },
        questions: {
          include: { question: { include: { chapter: { include: { subject: true } } } } },
          orderBy: { order: 'asc' },
        },
        createdBy: { select: { id: true, name: true } },
      },
    });
    if (!paper) return res.status(404).json({ error: 'Paper not found' });
    res.json(paper);
  } catch (err) {
    next(err);
  }
});

// PUT /questions/papers/:id - update paper metadata / status
router.put('/papers/:id', [
  body('title').optional().trim().notEmpty(),
  body('status').optional().isIn(paperStatusEnum),
  body('questionPaperPdf').optional().trim(),
  body('answerKeyPdf').optional().trim(),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const paper = await prisma.generatedPaper.update({
      where: { id: Number(req.params.id) },
      data: clean(req.body),
    });
    res.json(paper);
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Paper not found' });
    next(err);
  }
});

// POST /questions/papers/:id/pdf - generate PDF (placeholder for PDF generation service)
router.post('/papers/:id/pdf', async (req, res, next) => {
  try {
    const paper = await prisma.generatedPaper.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        blueprint: true,
        questions: {
          include: { question: true },
          orderBy: { order: 'asc' },
        },
      },
    });
    if (!paper) return res.status(404).json({ error: 'Paper not found' });

    // This is a placeholder — in production, call a PDF generation service
    // (puppeteer, pdf-lib, or external API) and upload to storage
    // For now, return the data needed to build the PDF on frontend

    res.json({
      paper,
      message: 'PDF generation endpoint — implement with your preferred PDF library',
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /questions/papers/:id
router.delete('/papers/:id', async (req, res, next) => {
  try {
    await prisma.generatedPaper.delete({ where: { id: Number(req.params.id) } });
    res.json({ message: 'Paper deleted' });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Paper not found' });
    next(err);
  }
});

// ---------- STATS / ANALYTICS ----------

// GET /questions/stats?subjectId=1&classId=1
router.get('/stats/overview', async (req, res, next) => {
  try {
    const { subjectId, classId } = req.query;
    const where = {};
    if (subjectId || classId) {
      where.chapter = {};
      if (subjectId) where.chapter.subjectId = Number(subjectId);
      if (classId) where.chapter.subject = { classId: Number(classId) };
    }

    const [total, byType, byDifficulty, byBloom, byChapter] = await Promise.all([
      prisma.question.count({ where }),
      prisma.question.groupBy({ by: ['type'], where, _count: { type: true } }),
      prisma.question.groupBy({ by: ['difficulty'], where, _count: { difficulty: true } }),
      prisma.question.groupBy({ by: ['bloomLevel'], where, _count: { bloomLevel: true } }),
      prisma.question.groupBy({
        by: ['chapterId'],
        where,
        _count: { chapterId: true },
        _sum: { marks: true },
      }),
    ]);

    // Enrich chapter stats with names
    const chapterIds = byChapter.map(c => c.chapterId);
    const chapters = await prisma.chapter.findMany({
      where: { id: { in: chapterIds } },
      include: { subject: true },
    });
    const chapterMap = Object.fromEntries(chapters.map(c => [c.id, c]));

    res.json({
      total,
      byType: byType.map(t => ({ type: t.type, count: t._count.type })),
      byDifficulty: byDifficulty.map(d => ({ difficulty: d.difficulty, count: d._count.difficulty })),
      byBloom: byBloom.map(b => ({ bloomLevel: b.bloomLevel || 'UNSET', count: b._count.bloomLevel })),
      byChapter: byChapter.map(c => ({
        chapterId: c.chapterId,
        chapterName: chapterMap[c.chapterId]?.name || 'Unknown',
        subjectName: chapterMap[c.chapterId]?.subject?.name || 'Unknown',
        count: c._count.chapterId,
        totalMarks: c._sum.marks || 0,
      })),
    });
  } catch (err) {
    next(err);
  }
});

// NOTE: must stay LAST among GET routes. '/:id' matches any single path
// segment, so declared earlier it swallows /blueprints and /papers.
// GET /questions/:id
router.get('/:id', async (req, res, next) => {
  try {
    const question = await prisma.question.findUnique({
      where: { id: Number(req.params.id) },
      include: {
        chapter: { include: { subject: { include: { class: true } } } },
        createdBy: { select: { id: true, name: true } },
      },
    });
    if (!question) return res.status(404).json({ error: 'Question not found' });
    res.json(question);
  } catch (err) {
    next(err);
  }
});

module.exports = router;